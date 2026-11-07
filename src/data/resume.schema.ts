import { z } from "astro/zod";

// Shared by the content collection and the dev error overlay (src/integrations/resume-error-overlay.mjs).
export const resumeSchema = z.object({
  profile: z.object({
    name: z.string(),
    headline: z.string(),
    level: z.string(),
    location: z.string(),
    contact: z.object({
      email: z.string(),
      linkedin: z.string(),
      github: z.string().optional(),
      website: z.string().optional(),
    }),
    summary: z.string(),
  }),
  core_strengths: z.array(z.string()),
  experience: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      scope: z.string().optional(),
      location: z.string().optional(),
      start: z.string(),
      end: z.string(),
      summary: z.string(),
      highlights: z.array(z.string()),
      impact: z.string(),
      patents: z.array(z.object({
        title: z.string(),
        description: z.string(),
        number: z.string(),
        issued: z.string(),
        assignee: z.string(),
        href: z.string(),
        full_title: z.string().optional(),
      })).optional(),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      tagline: z.string(),
      href: z.string().optional(),
      description: z.string().optional(),
      start: z.string().optional(),
      highlights: z.array(z.string()),
    }).superRefine((project, ctx) => {
      const hasHref = Boolean(project.href?.trim());
      const hasDescription = Boolean(project.description?.trim());

      if (hasHref === hasDescription) {
        ctx.addIssue({
          code: "custom",
          message: "Project must include either href or description, but not both.",
          path: hasHref ? ["description"] : ["href"],
        });
      }
    }),
  ).optional(),
  education: z.object({
    degree: z.string(),
    school: z.string(),
    start: z.string().optional(),
    end: z.string().optional(),
  }),
  technologies: z.array(z.string()),
});
