// Preload in the test server only. No provider call leaves the process.
import assert from "node:assert/strict";
import {libraryStory} from "../library-reading.mjs";

const request = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (new URL(url).hostname === "127.0.0.1") return request(url, options);
  const job = JSON.parse(options.body);
  const text = JSON.stringify(libraryStory.reply);
  if (url === "https://api.anthropic.com/v1/messages") {
    assert.equal(job.model, "claude-sonnet-5-5");
    assert.equal(options.headers["x-api-key"], "fixture-second");
    return Response.json({content:[{type:"text", text}]});
  }
  assert.equal(url, "https://api.openai.com/v1/chat/completions");
  assert.equal(job.model, "gpt-6.2-sol");
  assert.equal(options.headers.Authorization, "Bearer fixture-first");
  return Response.json({choices:[{message:{content:text}}]});
};
