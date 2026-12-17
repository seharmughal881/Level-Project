import type { MetadataRoute } from "next";
import { allPapers, CLASSES, SUBJECTS, viewerPath } from "@/lib/papers";
import { classesWithQuestions, subjectsWithQuestions as mockSubjects } from "@/lib/mocks";
import { absoluteUrl } from "@/lib/site";

// One sitemap for the whole archive: ~7,150 URLs, well under the 50,000-entry limit.
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/past-papers"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: absoluteUrl("/repeated-questions"), lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/mock-tests"), lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/search"), lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/register"), lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: absoluteUrl("/demo"), lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/contact"), lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
  for (const c of CLASSES) {
    entries.push({ url: absoluteUrl(`/past-papers/${c.id}`), lastModified: now, changeFrequency: "weekly", priority: 0.8 });
    for (const s of SUBJECTS[c.id]) {
      entries.push({ url: absoluteUrl(`/past-papers/${c.id}/${s.slug}`), lastModified: now, changeFrequency: "weekly", priority: 0.7 });
    }
  }
  // Mock examinations: the class pickers and every subject whose question bank is ready.
  for (const classId of classesWithQuestions()) {
    entries.push({ url: absoluteUrl(`/mock-tests/${classId}`), lastModified: now, changeFrequency: "weekly", priority: 0.7 });
    for (const s of mockSubjects(classId)) {
      entries.push({ url: absoluteUrl(`/mock-tests/${classId}/${s.slug}`), lastModified: now, changeFrequency: "weekly", priority: 0.7 });
    }
  }
  // Filtered bank views (/repeated-questions?class=…&subject=…) are deliberately not listed:
  // Next writes <loc> unescaped, so a raw "&" would make the whole sitemap invalid XML.
  for (const p of allPapers()) {
    entries.push({ url: absoluteUrl(viewerPath(p)), changeFrequency: "yearly", priority: p.year >= 2022 ? 0.6 : 0.4 });
  }
  return entries;
}
