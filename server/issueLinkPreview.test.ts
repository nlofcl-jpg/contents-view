import { describe, expect, it, vi } from "vitest";
import { fetchIssueLinkPreview, parseIssueLinkMetadata } from "./issueLinkPreview";

const { resolve4, request } = vi.hoisted(() => ({ resolve4: vi.fn(), request: vi.fn() }));
vi.mock("node:dns/promises", () => ({ Resolver: class { resolve4 = resolve4; } }));
vi.mock("node:https", () => ({ get: request }));

describe("article link preview", () => {
  it("reads only card text and preserves the original address", () => {
    const html = Buffer.from('<meta property="og:site_name" content="Example &amp; Co"><meta name="description" content="A short description">');
    expect(parseIssueLinkMetadata(html, "https://example.com/article")).toEqual({
      href: "https://example.com/article",
      siteName: "Example & Co",
      description: "A short description",
      align: "left",
    });
  });

  it("falls back to the domain without requesting non-public addresses", async () => {
    resolve4.mockResolvedValueOnce(["127.0.0.1"]);
    expect(await fetchIssueLinkPreview("https://internal.example/article")).toMatchObject({
      siteName: "internal.example", description: "",
    });
    expect(request).not.toHaveBeenCalled();
  });
});
