import { getDefaultRESTRequest } from "@hoppscotch/data"
import { describe, expect, test } from "vitest"

import { runTestScript } from "~/web"
import { fakeResponse } from "~/utils/test-helpers"

const iterationContext = {
  index: 1,
  count: 3,
  data: {
    username: "alice",
    active: true,
    expectedStatus: 200,
    empty: "",
  },
}

describe("collection runner iteration context", () => {
  test("exposes Postman-compatible iteration metadata and dataset values", async () => {
    const result = await runTestScript(
      `
        pm.test("iteration context is available", () => {
          pm.expect(pm.info.iteration).to.equal(1)
          pm.expect(pm.info.iterationCount).to.equal(3)
          pm.expect(pm.iterationData.get("username")).to.equal("alice")
          pm.expect(pm.iterationData.get("active")).to.equal(true)
          pm.expect(pm.iterationData.has("empty")).to.equal(true)
          pm.expect(pm.iterationData.has("missing")).to.equal(false)
          pm.expect(pm.iterationData.toObject()).to.deep.equal({
            username: "alice",
            active: true,
            expectedStatus: 200,
            empty: "",
          })
        })
      `,
      {
        envs: { global: [], selected: [] },
        request: getDefaultRESTRequest(),
        response: fakeResponse,
        cookies: null,
        iterationContext,
        experimentalScriptingSandbox: true,
      },
    )

    expect(result).toEqualRight(
      expect.objectContaining({
        tests: expect.objectContaining({
          children: [
            expect.objectContaining({
              descriptor: "iteration context is available",
              expectResults: expect.arrayContaining([
                expect.objectContaining({ status: "pass" }),
              ]),
            }),
          ],
        }),
      }),
    )
  })

  test("exposes the native hopp.iteration API", async () => {
    const result = await runTestScript(
      `
        hopp.test("native iteration context is available", () => {
          hopp.expect(hopp.iteration.index).toBe(1)
          hopp.expect(hopp.iteration.count).toBe(3)
          hopp.expect(hopp.iteration.data.get("username")).toBe("alice")
          hopp.expect(hopp.iteration.data.has("missing")).toBe(false)
        })
      `,
      {
        envs: { global: [], selected: [] },
        request: getDefaultRESTRequest(),
        response: fakeResponse,
        cookies: null,
        iterationContext,
        experimentalScriptingSandbox: true,
      },
    )

    expect(result).toEqualRight(
      expect.objectContaining({
        tests: expect.objectContaining({
          children: [
            expect.objectContaining({
              descriptor: "native iteration context is available",
              expectResults: expect.arrayContaining([
                expect.objectContaining({ status: "pass" }),
              ]),
            }),
          ],
        }),
      }),
    )
  })
})
