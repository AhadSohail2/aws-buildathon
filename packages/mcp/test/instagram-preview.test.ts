import { describe, expect, it } from "vitest";
import {
  extractInstagramDraftPreview,
  parseToolPayload,
} from "../src/instagram-preview";

describe("parseToolPayload", () => {
  it("parses MCP text content JSON", () => {
    expect(
      parseToolPayload({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              status: "confirmation_required",
              imageUrl: "https://cdn.example.com/a.jpg",
              caption: "Hello",
            }),
          },
        ],
      }),
    ).toMatchObject({
      status: "confirmation_required",
      imageUrl: "https://cdn.example.com/a.jpg",
    });
  });
});

describe("extractInstagramDraftPreview", () => {
  it("finds the draft from generateText steps", () => {
    const preview = extractInstagramDraftPreview({
      steps: [
        {
          toolResults: [
            {
              toolName: "generate_instagram_post",
              result: {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify({
                      status: "confirmation_required",
                      imageUrl: "https://cdn.example.com/post.jpg",
                      caption: "Blue kameez",
                    }),
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(preview).toEqual({
      imageUrl: "https://cdn.example.com/post.jpg",
      caption: "Blue kameez",
    });
  });

  it("ignores non-confirmation tool results", () => {
    expect(
      extractInstagramDraftPreview({
        steps: [
          {
            toolResults: [
              {
                toolName: "generate_instagram_post",
                result: { ok: false, error: "not linked" },
              },
            ],
          },
        ],
      }),
    ).toBeNull();
  });
});
