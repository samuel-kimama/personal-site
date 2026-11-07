import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { resumeSchema } from "./data/resume.schema";

const resume = defineCollection({
  loader: glob({ base: "./src/data", pattern: "resume.yaml" }),
  schema: resumeSchema,
});

export const collections = { resume };
