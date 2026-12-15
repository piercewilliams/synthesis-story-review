import {providerSettings} from "./sponsored-review.mjs";

// Each browser route identifies one fixed provider/model pair. Only the server
// resolves credentials. Machine API jobs continue to use the primary reviewer.
export function reviewerRoutes(primary, env) {
  const routes = new Map([["/api/review", primary]]);
  const config = env.STORY_REVIEW_ALTERNATE_REVIEWERS;
  if (config === undefined) return {routes};
  const invalid = () => new Error("Check STORY_REVIEW_ALTERNATE_REVIEWERS. Use distinct catalog models with a server key for each provider on a private installation.");
  let extra;
  try { extra = JSON.parse(config); } catch { throw invalid(); }
  if (!Array.isArray(extra)) throw invalid();
  if (!extra.length) return {routes};
  if (env.STORY_REVIEW_HOST_ACCESS !== "private" || !primary.key) throw invalid();

  const choices = [];
  function register(settings) {
    const {provider, model, label} = settings;
    const id = provider + "." + model;
    const path = "/api/review/" + id;
    if (routes.has(path) || !/^[a-z0-9][a-z0-9._-]{0,127}$/i.test(id)) throw invalid();
    routes.set(path, settings);
    choices.push({id, provider, model, label});
  }
  register(primary);
  for (const item of extra) {
    if (!item || typeof item.provider !== "string" || !item.provider ||
        typeof item.model !== "string" || !item.model ||
        Object.keys(item).some(key=>key !== "provider" && key !== "model")) throw invalid();
    const {provider, model} = item;
    const key = provider === primary.provider ? primary.key : env["STORY_REVIEW_" + provider.toUpperCase() + "_KEY"];
    const settings = providerSettings({STORY_REVIEW_REVIEW_PROVIDER:provider,
      STORY_REVIEW_REVIEW_MODEL:model, STORY_REVIEW_REVIEW_KEY:key});
    if (!settings || !key?.trim()) throw invalid();
    register(settings);
  }
  return {routes, choices};
}
