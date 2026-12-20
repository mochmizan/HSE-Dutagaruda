/// <reference types="bun-types" />
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { sopCategories, sopFiles } from "../db/schema.js";

type Row = Record<string, unknown> & { id: string };

const tables = new Map<unknown, Map<string, Row>>();
tables.set(sopCategories, new Map<string, Row>());
tables.set(sopFiles, new Map<string, Row>());

let activeUser = {
  id: "user-sup-1",
  email: "pengawas@contoh.id",
  name: "Pengawas Demo",
  role: "supervisor",
  companyId: "comp-a",
};

const s3Store = new Map<string, { bytes: Uint8Array; mime: string }>();
const deletedS3Keys: string[] = [];

const SNAKE_TO_CAMEL: Record<string, string> = {
  id: "id",
  company_id: "companyId",
  category_id: "categoryId",
  sort_order: "sortOrder",
  created_by: "createdBy",
  created_at: "createdAt",
  file_name: "fileName",
  file_type: "fileType",
  s3_key: "s3Key",
  uploaded_by: "uploadedBy",
};

interface FilterOp {
  col: string;
  op: "eq" | "in";
  value: unknown;
}

function extractFilters(expr: unknown): FilterOp[] {
  const filters: FilterOp[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const chunks = (node as { queryChunks?: unknown[] }).queryChunks;
    if (!Array.isArray(chunks)) return;
    let colName: string | null = null;
    for (const chunk of chunks) {
      if (chunk && typeof chunk === "object") {
        if ("name" in chunk && "table" in chunk) {
          colName = String((chunk as { name: string }).name);
        } else if ("encoder" in chunk && "value" in chunk && colName) {
          const val = (chunk as { value: unknown }).value;
          filters.push({
            col: SNAKE_TO_CAMEL[colName] ?? colName,
            op: Array.isArray(val) ? "in" : "eq",
            value: val,
          });
          colName = null;
        } else if ("queryChunks" in chunk) {
          walk(chunk);
        }
      }
    }
  };
  walk(expr);
  return filters;
}

function matchRow(row: Row, filters: FilterOp[]): boolean {
  for (const f of filters) {
    const actual = row[f.col];
    if (f.op === "in") {
      if (!Array.isArray(f.value) || !f.value.includes(actual)) return false;
    } else if (actual !== f.value) {
      return false;
    }
  }
  return true;
}

function getStore(table: unknown): Map<string, Row> {
  const s = tables.get(table);
  if (!s) throw new Error("Tabel tidak dikenal di fakeDb");
  return s;
}

function queryRows(table: unknown, expr?: unknown): Row[] {
  const rows = [...getStore(table).values()];
  if (!expr) return rows;
  return rows.filter((r) => matchRow(r, extractFilters(expr)));
}

const fakeDb = {
  select: (_cols?: unknown) => ({
    from: (table: unknown) => {
      const makeResult = (expr?: unknown) => {
        const list = () => queryRows(table, expr);
        return {
          limit: async (n: number) => list().slice(0, n),
          orderBy: () => ({
            limit: async (n: number) => list().slice(0, n),
            then: (res: (v: Row[]) => void, rej?: (e: unknown) => void) =>
              Promise.resolve(list()).then(res, rej),
          }),
          then: (res: (v: Row[]) => void, rej?: (e: unknown) => void) =>
            Promise.resolve(list()).then(res, rej),
        };
      };
      return {
        where: (expr: unknown) => makeResult(expr),
        orderBy: () => makeResult(),
      };
    },
  }),
  insert: (table: unknown) => ({
    values: (input: Row | Row[]) => {
      const rows = (Array.isArray(input) ? input : [input]).map((r) => ({
        createdAt: new Date(),
        ...r,
      }));
      for (const r of rows) {
        getStore(table).set(r.id, r);
      }
      return {
        returning: async () => rows,
      };
    },
  }),
  delete: (table: unknown) => ({
    where: (expr: unknown) => {
      const matched = queryRows(table, expr);
      const store = getStore(table);
      for (const r of matched) {
        store.delete(r.id);
        if (table === sopCategories) {
          const fileStore = getStore(sopFiles);
          for (const [fid, frow] of fileStore.entries()) {
            if (frow.categoryId === r.id) fileStore.delete(fid);
          }
        }
      }
      return {
        returning: async () => matched,
        then: (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
          Promise.resolve(undefined).then(res, rej),
      };
    },
  }),
};

mock.module("../db/client.js", () => ({ db: fakeDb }));
mock.module("../auth/middleware.js", () => {
  const SUPERVISOR_ROLES = new Set(["owner", "admin", "supervisor"]);
  const isSupervisorRole = (role: string) => SUPERVISOR_ROLES.has(role);
  return {
    SUPERVISOR_ROLES,
    isSupervisorRole,
    requireSession: createMiddleware(async (c, next) => {
      c.set("user", activeUser);
      await next();
    }),
    requireSupervisor: createMiddleware(async (c, next) => {
      const u = c.get("user") as typeof activeUser;
      if (!u || !isSupervisorRole(u.role)) {
        throw new HTTPException(403, {
          message: "Hanya supervisor yang dapat mengelola SOP.",
        });
      }
      await next();
    }),
    companyId: (c: { get(k: string): { companyId: string } }) => c.get("user").companyId,
  };
});
mock.module("../storage.js", () => ({
  putBytes: async (key: string, bytes: Uint8Array, mime: string) => {
    s3Store.set(key, { bytes: new Uint8Array(bytes), mime });
  },
  getBytes: async (key: string) => {
    const entry = s3Store.get(key);
    if (!entry) throw new Error("NoSuchKey");
    return entry.bytes;
  },
  deleteObject: async (key: string) => {
    deletedS3Keys.push(key);
    s3Store.delete(key);
  },
}));

const { sopApp } = await import("./sop.js");

const testApp = new Hono()
  .onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ detail: err.message, status: err.status }, err.status);
    }
    return c.json({ detail: String(err), status: 500 }, 500);
  })
  .route("/api/sop", sopApp);

const VALID_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]);
const VALID_XLSX_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
const INVALID_BYTES = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f]);

beforeEach(() => {
  for (const store of tables.values()) store.clear();
  s3Store.clear();
  deletedS3Keys.length = 0;
  activeUser = {
    id: "user-sup-1",
    email: "pengawas@contoh.id",
    name: "Pengawas Demo",
    role: "supervisor",
    companyId: "comp-a",
  };
});

describe("SOP API", () => {
  test("supervisor can create category, upload PDF & XLSX, list, download, and delete", async () => {
    const createRes = await testApp.request("/api/sop/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Tanggap Darurat" }),
    });
    expect(createRes.status).toBe(201);
    const cat = (await createRes.json()) as { id: string; name: string; files: unknown[] };
    expect(cat.name).toBe("Tanggap Darurat");
    expect(cat.files).toEqual([]);

    const pdfForm = new FormData();
    pdfForm.append("file", new File([VALID_PDF_BYTES], "evakuasi.pdf", { type: "application/pdf" }));
    pdfForm.append("title", "Prosedur Evakuasi");
    const pdfRes = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: pdfForm,
    });
    expect(pdfRes.status).toBe(201);
    const pdfFile = (await pdfRes.json()) as {
      id: string;
      title: string;
      fileType: string;
      mime: string;
    };
    expect(pdfFile.title).toBe("Prosedur Evakuasi");
    expect(pdfFile.fileType).toBe("pdf");
    expect(pdfFile.mime).toBe("application/pdf");

    const xlsxForm = new FormData();
    xlsxForm.append("file", new File([VALID_XLSX_BYTES], "matriks-risiko.xlsx"));
    const xlsxRes = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: xlsxForm,
    });
    expect(xlsxRes.status).toBe(201);
    const xlsxFile = (await xlsxRes.json()) as {
      id: string;
      title: string;
      fileType: string;
      mime: string;
    };
    expect(xlsxFile.title).toBe("matriks-risiko");
    expect(xlsxFile.fileType).toBe("xlsx");
    expect(xlsxFile.mime).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    const listRes = await testApp.request("/api/sop/categories");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: Array<{ id: string; name: string; files: Array<{ id: string }> }>;
    };
    expect(listBody.items).toHaveLength(1);
    expect(listBody.items[0].files).toHaveLength(2);

    const contentRes = await testApp.request(`/api/sop/files/${pdfFile.id}/content`);
    expect(contentRes.status).toBe(200);
    expect(contentRes.headers.get("Content-Type")).toBe("application/pdf");
    expect(contentRes.headers.get("Content-Disposition")).toContain("inline");
    const downloaded = new Uint8Array(await contentRes.arrayBuffer());
    expect(Array.from(downloaded)).toEqual(Array.from(VALID_PDF_BYTES));

    const delFileRes = await testApp.request(`/api/sop/files/${pdfFile.id}`, {
      method: "DELETE",
    });
    expect(delFileRes.status).toBe(200);
    expect(deletedS3Keys.length).toBe(1);

    const delCatRes = await testApp.request(`/api/sop/categories/${cat.id}`, {
      method: "DELETE",
    });
    expect(delCatRes.status).toBe(200);
    expect(deletedS3Keys.length).toBe(2);

    const afterList = (await (await testApp.request("/api/sop/categories")).json()) as {
      items: unknown[];
    };
    expect(afterList.items).toHaveLength(0);
  });

  test("non-supervisor (member) can read/download but gets 403 on write/delete", async () => {
    const createRes = await testApp.request("/api/sop/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Umum" }),
    });
    const cat = (await createRes.json()) as { id: string };

    const pdfForm = new FormData();
    pdfForm.append("file", new File([VALID_PDF_BYTES], "panduan.pdf"));
    const uploadRes = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: pdfForm,
    });
    const uploaded = (await uploadRes.json()) as { id: string };

    activeUser = {
      id: "user-staf-1",
      email: "staf@contoh.id",
      name: "Staf Lapangan",
      role: "member",
      companyId: "comp-a",
    };

    const listRes = await testApp.request("/api/sop/categories");
    expect(listRes.status).toBe(200);

    const dlRes = await testApp.request(`/api/sop/files/${uploaded.id}/content`);
    expect(dlRes.status).toBe(200);

    const postCat = await testApp.request("/api/sop/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Ditolak" }),
    });
    expect(postCat.status).toBe(403);

    const delCat = await testApp.request(`/api/sop/categories/${cat.id}`, {
      method: "DELETE",
    });
    expect(delCat.status).toBe(403);

    const badForm = new FormData();
    badForm.append("file", new File([VALID_PDF_BYTES], "tolak.pdf"));
    const postFile = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: badForm,
    });
    expect(postFile.status).toBe(403);

    const delFile = await testApp.request(`/api/sop/files/${uploaded.id}`, {
      method: "DELETE",
    });
    expect(delFile.status).toBe(403);
  });

  test("rejects invalid file magic bytes and non-PDF/XLSX files with 400", async () => {
    const createRes = await testApp.request("/api/sop/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Validasi" }),
    });
    const cat = (await createRes.json()) as { id: string };

    const spoofedPdf = new FormData();
    spoofedPdf.append("file", new File([INVALID_BYTES], "palsu.pdf", { type: "application/pdf" }));
    const res1 = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: spoofedPdf,
    });
    expect(res1.status).toBe(400);

    const zipNotXlsx = new FormData();
    zipNotXlsx.append("file", new File([VALID_XLSX_BYTES], "arsip.zip"));
    const res2 = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: zipNotXlsx,
    });
    expect(res2.status).toBe(400);
  });

  test("enforces cross-company isolation with 404", async () => {
    const createRes = await testApp.request("/api/sop/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Rahasia A" }),
    });
    const cat = (await createRes.json()) as { id: string };

    const pdfForm = new FormData();
    pdfForm.append("file", new File([VALID_PDF_BYTES], "rahasia.pdf"));
    const uploadRes = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: pdfForm,
    });
    const uploaded = (await uploadRes.json()) as { id: string };

    activeUser = {
      id: "user-sup-b",
      email: "sup@b.id",
      name: "Supervisor B",
      role: "supervisor",
      companyId: "comp-b",
    };

    const listB = (await (await testApp.request("/api/sop/categories")).json()) as {
      items: unknown[];
    };
    expect(listB.items).toHaveLength(0);

    const contentB = await testApp.request(`/api/sop/files/${uploaded.id}/content`);
    expect(contentB.status).toBe(404);

    const delFileB = await testApp.request(`/api/sop/files/${uploaded.id}`, {
      method: "DELETE",
    });
    expect(delFileB.status).toBe(404);

    const delCatB = await testApp.request(`/api/sop/categories/${cat.id}`, {
      method: "DELETE",
    });
    expect(delCatB.status).toBe(404);

    const uploadToA = new FormData();
    uploadToA.append("file", new File([VALID_PDF_BYTES], "coba.pdf"));
    const postToA = await testApp.request(`/api/sop/categories/${cat.id}/files`, {
      method: "POST",
      body: uploadToA,
    });
    expect(postToA.status).toBe(404);
  });
});
