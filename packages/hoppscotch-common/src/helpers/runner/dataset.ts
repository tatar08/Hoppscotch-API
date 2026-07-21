import { Environment } from "@hoppscotch/data"
import Papa from "papaparse"

export type DatasetValue = string | number | boolean | null
export type DatasetRow = Record<string, DatasetValue>
export type DatasetFormat = "csv" | "json"
export type DatasetExhaustionPolicy = "stop" | "cycle" | "repeat-last"

export type IterationContext = {
  index: number
  count: number
  data: DatasetRow
}

export type ParsedDataset = {
  name: string
  format: DatasetFormat
  columns: string[]
  rows: DatasetRow[]
}

export type DatasetSummary = Omit<ParsedDataset, "rows"> & {
  id: string
  rowCount: number
}

export type DatasetParseResult =
  | { success: true; dataset: ParsedDataset }
  | { success: false; errors: string[] }

export const DATASET_LIMITS = {
  maxFileSize: 10 * 1024 * 1024,
  maxRows: 10_000,
  maxColumns: 200,
  previewRows: 10,
} as const

const runtimeDatasets = new Map<string, ParsedDataset>()

const validateDataset = (
  name: string,
  format: DatasetFormat,
  rows: DatasetRow[],
  columns: string[]
): DatasetParseResult => {
  const errors: string[] = []

  if (rows.length === 0) errors.push("The dataset does not contain any rows.")
  if (rows.length > DATASET_LIMITS.maxRows) {
    errors.push(`The dataset exceeds the ${DATASET_LIMITS.maxRows} row limit.`)
  }
  if (columns.length === 0) errors.push("The dataset does not contain columns.")
  if (columns.length > DATASET_LIMITS.maxColumns) {
    errors.push(
      `The dataset exceeds the ${DATASET_LIMITS.maxColumns} column limit.`
    )
  }
  if (columns.some((column) => column.trim().length === 0)) {
    errors.push("Dataset column names cannot be empty.")
  }
  if (new Set(columns).size !== columns.length) {
    errors.push("Dataset column names must be unique.")
  }

  return errors.length > 0
    ? { success: false, errors }
    : { success: true, dataset: { name, format, columns, rows } }
}

const parseCSV = (name: string, source: string): DatasetParseResult => {
  const parsed = Papa.parse<DatasetRow>(source.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
  })

  const parseErrors = parsed.errors.map((error) => {
    const row = typeof error.row === "number" ? ` at row ${error.row + 1}` : ""
    return `${error.message}${row}.`
  })
  if (parseErrors.length > 0) return { success: false, errors: parseErrors }

  const columns = parsed.meta.fields ?? []
  const rows = parsed.data.map((row) =>
    Object.fromEntries(columns.map((column) => [column, row[column] ?? ""]))
  )

  return validateDataset(name, "csv", rows, columns)
}

const isDatasetValue = (value: unknown): value is DatasetValue =>
  value === null ||
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean"

const parseJSON = (name: string, source: string): DatasetParseResult => {
  let value: unknown

  try {
    value = JSON.parse(source.replace(/^\uFEFF/, ""))
  } catch (error) {
    return {
      success: false,
      errors: [
        `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      ],
    }
  }

  if (!Array.isArray(value)) {
    return { success: false, errors: ["The JSON root must be an array."] }
  }

  const errors: string[] = []
  const rows: DatasetRow[] = []
  const columns: string[] = []

  value.forEach((item, index) => {
    if (item === null || Array.isArray(item) || typeof item !== "object") {
      errors.push(`JSON row ${index + 1} must be an object.`)
      return
    }

    const row: DatasetRow = {}
    Object.entries(item).forEach(([key, cell]) => {
      const normalizedKey = key.trim()
      if (!normalizedKey) {
        errors.push(`JSON row ${index + 1} contains an empty property name.`)
      } else if (!isDatasetValue(cell)) {
        errors.push(
          `JSON row ${index + 1}, property "${normalizedKey}" must be a primitive value or null.`
        )
      } else {
        row[normalizedKey] = cell
        if (!columns.includes(normalizedKey)) columns.push(normalizedKey)
      }
    })
    rows.push(row)
  })

  if (errors.length > 0) return { success: false, errors }
  return validateDataset(name, "json", rows, columns)
}

export const parseDataset = (
  fileName: string,
  source: string
): DatasetParseResult => {
  if (new Blob([source]).size > DATASET_LIMITS.maxFileSize) {
    return {
      success: false,
      errors: ["The dataset exceeds the 10 MB file size limit."],
    }
  }

  const extension = fileName.split(".").pop()?.toLowerCase()
  if (extension !== "csv" && extension !== "json") {
    return {
      success: false,
      errors: ["Unsupported dataset type. Select a CSV or JSON file."],
    }
  }

  return extension === "csv"
    ? parseCSV(fileName, source)
    : parseJSON(fileName, source)
}

export const registerRuntimeDataset = (
  dataset: ParsedDataset
): DatasetSummary => {
  const id =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  runtimeDatasets.set(id, dataset)

  return {
    id,
    name: dataset.name,
    format: dataset.format,
    columns: dataset.columns,
    rowCount: dataset.rows.length,
  }
}

export const getRuntimeDataset = (id?: string): ParsedDataset | undefined =>
  id ? runtimeDatasets.get(id) : undefined

export const removeRuntimeDataset = (id?: string): void => {
  if (id) runtimeDatasets.delete(id)
}

export const getDatasetRow = (
  dataset: ParsedDataset | undefined,
  iteration: number,
  policy: DatasetExhaustionPolicy
): DatasetRow | undefined => {
  if (!dataset) return undefined
  if (iteration < dataset.rows.length) return dataset.rows[iteration]
  if (policy === "cycle") return dataset.rows[iteration % dataset.rows.length]
  if (policy === "repeat-last") return dataset.rows.at(-1)
  return undefined
}

const serializeDatasetValue = (value: DatasetValue): string =>
  value === null ? "null" : String(value)

export const datasetRowToEnvironment = (
  row?: DatasetRow
): Environment["variables"] =>
  row
    ? Object.entries(row).map(([key, value]) => ({
        key,
        initialValue: serializeDatasetValue(value),
        currentValue: serializeDatasetValue(value),
        secret: false,
      }))
    : []
