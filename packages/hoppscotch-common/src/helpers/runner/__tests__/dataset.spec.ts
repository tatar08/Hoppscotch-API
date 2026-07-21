import { describe, expect, test } from "vitest"

import {
  datasetRowToEnvironment,
  getDatasetRow,
  parseDataset,
} from "../dataset"

describe("runner datasets", () => {
  test("parses CSV with quoted commas, newlines, BOM, and empty cells", () => {
    const result = parseDataset(
      "users.csv",
      '\uFEFFname,note,token\r\nAlice,"hello, world",\r\nBob,"line 1\nline 2",abc'
    )

    expect(result).toEqual({
      success: true,
      dataset: {
        name: "users.csv",
        format: "csv",
        columns: ["name", "note", "token"],
        rows: [
          { name: "Alice", note: "hello, world", token: "" },
          { name: "Bob", note: "line 1\nline 2", token: "abc" },
        ],
      },
    })
  })

  test("parses JSON and preserves primitive value types", () => {
    const result = parseDataset(
      "users.json",
      JSON.stringify([{ name: "Alice", active: true, count: 2, token: null }])
    )

    expect(result).toMatchObject({
      success: true,
      dataset: {
        columns: ["name", "active", "count", "token"],
        rows: [{ name: "Alice", active: true, count: 2, token: null }],
      },
    })
  })

  test("rejects invalid JSON row values", () => {
    const result = parseDataset("users.json", '[{"nested":{"id":1}}]')

    expect(result).toEqual({
      success: false,
      errors: [
        'JSON row 1, property "nested" must be a primitive value or null.',
      ],
    })
  })

  test("resolves exhaustion policies", () => {
    const dataset = {
      name: "data.json",
      format: "json" as const,
      columns: ["id"],
      rows: [{ id: 1 }, { id: 2 }],
    }

    expect(getDatasetRow(dataset, 2, "stop")).toBeUndefined()
    expect(getDatasetRow(dataset, 2, "cycle")).toEqual({ id: 1 })
    expect(getDatasetRow(dataset, 4, "repeat-last")).toEqual({ id: 2 })
  })

  test("keeps empty and null cells as defined variables", () => {
    expect(datasetRowToEnvironment({ empty: "", nullable: null })).toEqual([
      { key: "empty", initialValue: "", currentValue: "", secret: false },
      {
        key: "nullable",
        initialValue: "null",
        currentValue: "null",
        secret: false,
      },
    ])
  })
})
