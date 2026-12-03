import { existsSync, readdirSync } from "node:fs";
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

// Dev only: the content layer keeps serving the last valid resume when resume.yaml or a
// tailored resume in src/data/resumes/ fails to parse or validate, and only logs the error
// to the terminal. This surfaces those errors in the browser via Vite's error overlay
// until the file is fixed.
export default function resumeErrorOverlay() {
  return {
    name: "resume-error-overlay",
    hooks: {
      "astro:server:setup": ({ server }) => {
        const mainFile = path.join(server.config.root, "src/data/resume.yaml");
        const tailoredDir = path.join(server.config.root, "src/data/resumes");
        // Broken files and their errors; the overlay shows one at a time.
        const errors = new Map();

        const isResumeFile = (file) =>
          file === mainFile || (path.dirname(file) === tailoredDir && file.endsWith(".yaml"));

        async function check(file) {
          const name = path.relative(path.join(server.config.root, "src/data"), file);
          const source = await readFile(file, "utf-8");
          const lineCounter = new LineCounter();
          const doc = parseDocument(source, { lineCounter });

          if (doc.errors.length > 0) {
            const [error] = doc.errors;
            const [pos] = error.linePos ?? [];

            return {
              message: `YAML parse error in ${name}\n\n${error.message}`,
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
              message: `${name} does not match the resume schema\n\n${issues}`,
              loc: first.pos ? { file, line: first.pos.line, column: first.pos.col } : { file },
            };
          }

          return null;
        }

        function sendError(file, error) {
          server.ws.send({
            type: "error",
            err: { ...error, stack: "", id: file, plugin: "resume-error-overlay" },
          });
        }

        async function onFileEvent(changedPath) {
          const file = path.resolve(changedPath);

          if (!isResumeFile(file)) {
            return;
          }

          const error = await check(file);

          if (error) {
            errors.set(file, error);
            sendError(file, error);
          } else if (errors.delete(file)) {
            const [next] = errors;

            if (next) {
              sendError(...next);
            } else {
              server.ws.send({ type: "full-reload" });
            }
          }
        }

        server.watcher.add(tailoredDir);
        server.watcher.on("change", onFileEvent);
        server.watcher.on("add", onFileEvent);
        server.watcher.on("unlink", (deletedPath) => {
          if (errors.delete(path.resolve(deletedPath)) && errors.size === 0) {
            server.ws.send({ type: "full-reload" });
          }
        });

        // Re-show the overlay on page reloads while a file is still broken.
        server.ws.on("connection", () => {
          const [next] = errors;

          if (next) {
            sendError(...next);
          }
        });

        const tailoredFiles = existsSync(tailoredDir)
          ? readdirSync(tailoredDir).map((entry) => path.join(tailoredDir, entry))
          : [];

        for (const file of [mainFile, ...tailoredFiles].filter(isResumeFile)) {
          check(file).then((error) => {
            if (error) {
              errors.set(file, error);
            }
          });
        }
      },
    },
  };
}
