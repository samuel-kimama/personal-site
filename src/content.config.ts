import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { resumeSchema } from "./data/resume.schema";

const resume = defineCollection({
  loader: glob({ base: "./src/data", pattern: "resume.yaml" }),
  schema: resumeSchema,
});

// Tailored resumes: one YAML file per variant, rendered at /resume-pdf/<id>/.
const resumes = defineCollection({
  loader: glob({ base: "./src/data/resumes", pattern: "*.yaml" }),
  schema: resumeSchema,
});

export const collections = { resume, resumes };
