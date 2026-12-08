// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

const { POST } = await import("@/app/api/submit-enquiry/route");

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/submit-enquiry", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const valid = {
  type: "car",
  itemName: "1972 Mercedes 280SE",
  name: "Ali Khan",
  phone: "0316-5322764",
  email: "ali@example.com",
  message: "Is it still available?",
};

describe("POST /api/submit-enquiry", () => {
  beforeEach(() => {
    send.mockReset();
    send.mockResolvedValue({ data: { id: "1" }, error: null });
    process.env.RESEND_API_KEY = "test-key";
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("sends the admin an email for a valid enquiry", async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toMatchObject({
      to: "soulcarspakistan@gmail.com",
      replyTo: "ali@example.com",
      subject: "Buy Request: 1972 Mercedes 280SE",
    });
  });

  it("rejects malformed JSON and missing fields with 400, without sending", async () => {
    expect((await post("not json")).status).toBe(400);
    expect((await post({ ...valid, name: "  " })).status).toBe(400);
    expect((await post({ ...valid, itemUrl: "javascript:alert(1)" })).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("escapes HTML the customer typed so it cannot inject markup into the email", async () => {
    await post({ ...valid, message: '<img src=x onerror="alert(1)">' });
    const html: string = send.mock.calls[0][0].html;
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("includes a WhatsApp reply link with the customer's number", async () => {
    await post(valid);
    expect(send.mock.calls[0][0].html).toContain("https://wa.me/923165322764");
  });

  it("returns 503 when email is not configured", async () => {
    delete process.env.RESEND_API_KEY;
    expect((await post(valid)).status).toBe(503);
  });

  it("returns 500 when the email provider reports an error", async () => {
    send.mockResolvedValue({ data: null, error: { message: "domain not verified" } });
    const res = await post(valid);
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("domain not verified");
  });
});
