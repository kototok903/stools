import { expect, test } from "bun:test";
import { type CommentsPage, commentsToken, toCommentPost } from "./youtube-comment";

const GIF = "https://i.ytimg.com/c_exp/Ugw1/IMabc.webp?sqp=CK==&rs=A-b";

const page: CommentsPage = {
  onResponseReceivedEndpoints: [
    { items: [{ commentViewModel: { commentId: "Ugw1", commentKey: "text1", commentSurfaceKey: "surface1" } }] },
    { items: [{ commentViewModel: { commentId: "Ugw2", commentKey: "text2", commentSurfaceKey: "surface2" } }] },
  ],
  frameworkUpdates: {
    entityBatchUpdate: {
      mutations: [
        { entityKey: "text2", payload: { commentEntityPayload: { properties: { content: { content: "no gif" } } } } },
        { entityKey: "surface2", payload: { commentSurfaceEntityPayload: {} } },
        {
          entityKey: "surface1",
          payload: {
            commentSurfaceEntityPayload: {
              imageAttachmentViewModel: {
                commentImageAttachmentViewModel: { image: { sources: [{ url: GIF, width: 498, height: 400 }] } },
              },
            },
          },
        },
        {
          entityKey: "text1",
          payload: {
            commentEntityPayload: { properties: { content: { content: " swamp puppy" } }, author: { displayName: "@a-b" } },
          },
        },
      ],
    },
  },
};

test("finds the linked comment's GIF", () => {
  const url = "/api/media/i.ytimg.com/c_exp/Ugw1/IMabc.webp?sqp=CK==&rs=A-b";
  expect(toCommentPost(page, "Ugw1", { proxy: true })).toEqual({
    platform: "youtube-comment",
    id: "Ugw1",
    author: "a-b",
    text: "swamp puppy",
    items: [
      {
        kind: "image",
        width: 498,
        height: 400,
        preview: GIF,
        options: [
          { label: "GIF", ext: "gif", delivery: { type: "gif", url } },
          { label: "WEBP", ext: "webp", delivery: { type: "direct", url } },
        ],
      },
    ],
  });
});

test("only shows the GIF when the browser has no way to save it", () => {
  expect(toCommentPost(page, "Ugw1", { proxy: false })?.items).toMatchObject([{ preview: GIF, options: [] }]);
});

test("has no media for comments without a GIF", () => {
  expect(toCommentPost(page, "Ugw2", { proxy: true })).toMatchObject({ text: "no gif", items: [] });
});

test("returns nothing when YouTube leaves the comment out", () => {
  expect(toCommentPost(page, "Ugw3", { proxy: true })).toBeNull();
});

test("asks for the right video and comment", () => {
  const token = atob(decodeURIComponent(commentsToken("Gb0QHuklouA", "UgwpinEvAjA6pHH02ON4AaABAg")));
  expect(token).toStartWith("\x12\x0d\x12\x0bGb0QHuklouA\x18\x06\x32");
  expect(token).toContain("\x82\x01\x1aUgwpinEvAjA6pHH02ON4AaABAg");
});
