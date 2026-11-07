import { readFile } from "node:fs/promises";
import path from "node:path";
import { LineCounter, parseDocument } from "yaml";

// Finds the line/column for a schema issue path. A missing field has no node of
// its own, so this walks up to the closest ancestor that exists (e.g. the job entry).
function locate(doc, lineCounter, issuePath) {
  for (let depth = issuePath.length; depth >= 0; depth -= 1) {
    const node = depth === 0 ? doc.contents : doc.getIn(issuePath.slice(0, depth), true);

    if (node?.range) {
      return lineCounter.linePos(node.range[0]);
    }
  }

  return undefined;
}

// Dev only: the content layer keeps serving the last valid resume when resume.yaml
// fails to parse or validate, and only logs the error to the terminal. This surfaces
// those errors in the browser via Vite's error overlay until the file is fixed.
export default function resumeErrorOverlay() {
  return {
    name: "resume-error-overlay",
    hooks: {
      "astro:server:setup": ({ server }) => {
        const file = path.join(server.config.root, "src/data/resume.yaml");
        let lastError = null;

        async function check() {
          const source = await readFile(file, "utf-8");
          const lineCounter = new LineCounter();
          const doc = parseDocument(source, { lineCounter });

          if (doc.errors.length > 0) {
            const [error] = doc.errors;
            const [pos] = error.linePos ?? [];

            return {
              message: `YAML parse error in resume.yaml\n\n${error.message}`,
              loc: pos ? { file, line: pos.line, column: pos.col } : { file },
            };
          }

          const { resumeSchema } = await server.ssrLoadModule("/src/data/resume.schema.ts");
          const result = resumeSchema.safeParse(doc.toJS());

          if (!result.success) {
            const located = result.error.issues.map((issue) => ({
              issue,
              pos: locate(doc, lineCounter, issue.path),
            }));
            const issues = located
              .map(({ issue, pos }) => {
                const where = pos ? `line ${pos.line}: ` : "";

                return `  ${where}${issue.path.join(".")}: ${issue.message}`;
              })
              .join("\n");
            const [first] = located;

            return {
              message: `resume.yaml does not match the resume schema\n\n${issues}`,
              loc: first.pos ? { file, line: first.pos.line, column: first.pos.col } : { file },
            };
          }

          return null;
        }

        function sendError(error) {
          server.ws.send({
            type: "error",
            err: { ...error, stack: "", id: file, plugin: "resume-error-overlay" },
          });
        }

        server.watcher.on("change", async (changedPath) => {
          if (path.resolve(changedPath) !== file) {
            return;
          }

          const error = await check();

          if (error) {
            lastError = error;
            sendError(error);
          } else if (lastError) {
            lastError = null;
            server.ws.send({ type: "full-reload" });
          }
        });

        // Re-show the overlay on page reloads while the file is still broken.
        server.ws.on("connection", () => {
          if (lastError) {
            sendError(lastError);
          }
        });

        check().then((error) => {
          lastError = error;
        });
      },
    },
  };
}
