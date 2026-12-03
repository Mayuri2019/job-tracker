import { expect, test } from "@playwright/test";
import { generateManualPrep } from "../lib/prep/manual";
import { PrepContentSchema } from "../lib/prep/schema";
import { addDays, applicationsToCSV, buildICS, todayISO } from "../lib/utils";
import type { Application } from "../lib/types";

test.describe("manual interview preparation", () => {
  test("matches the spec example for a Senior SDET technical round", () => {
    const plan = generateManualPrep({
      company: "ABC Technologies",
      jobTitle: "Senior SDET",
      jobDescription: "Required skills: Java, Selenium, Playwright, REST Assured and Jenkins",
      round: "Technical Round 1",
      resumeText: "",
      interviewDate: addDays(todayISO(), 2),
    });
    expect(() => PrepContentSchema.parse(plan)).not.toThrow();

    const find = (s: string) => plan.topics.find((t) => t.title.startsWith(s));
    expect(find("Java Collections")?.priority).toBe("High");
    expect(find("Selenium Framework Architecture")?.priority).toBe("High");
    expect(find("Playwright Locators and Fixtures")?.priority).toBe("High");
    expect(find("REST Assured API Validation")?.priority).toBe("High");
    expect(find("Jenkins CI/CD Integration")?.priority).toBe("Medium");

    expect(plan.scenarios.length).toBeGreaterThan(0);
    expect(plan.coding.length).toBeGreaterThan(0);
    expect(plan.coding.every((c) => c.solution.length > 0)).toBe(true);
    expect(plan.checklist).toHaveLength(2); // two-day checklist
    expect(plan.estimatedHours).toBeGreaterThan(0);
  });

  test("flags skill gaps against resume text and raises priority", () => {
    const plan = generateManualPrep({
      company: "X", jobTitle: "QA Lead", jobDescription: "Selenium, Appium, Jenkins",
      round: "Technical Round 1", resumeText: "10 years Selenium Java, Jenkins pipelines", interviewDate: null,
    });
    expect(plan.skillGaps.map((g) => g.skill)).toEqual(["Appium"]);
    expect(plan.topics.find((t) => t.title.startsWith("Appium"))?.isSkillGap).toBe(true);
  });

  test("works for non-QA roles without recognised skills", () => {
    const plan = generateManualPrep({
      company: "Acme", jobTitle: "Product Manager", jobDescription: "Own the roadmap, stakeholder management",
      round: "HR Discussion", resumeText: "", interviewDate: null,
    });
    expect(plan.topics[0].priority).toBe("High");
    expect(plan.topics.length).toBeGreaterThan(1);
    expect(plan.coding).toHaveLength(0);
  });
});

test.describe("exports", () => {
  test("CSV escapes commas, quotes and newlines", () => {
    const app = {
      id: "1", company: 'ABC, "Tech"', job_title: "SDET", status: "Applied", notes: "line1\nline2", resume_shared: false,
    } as Application;
    const csv = applicationsToCSV([app], [], []);
    expect(csv.split("\r\n")[0]).toContain("Company,Job Title,Status");
    expect(csv).toContain('"ABC, ""Tech"""');
    expect(csv).toContain('"line1\nline2"');
  });

  test("ICS contains timed and all-day events", () => {
    const ics = buildICS([
      { uid: "a", title: "Tech Round, ABC", start: "2030-01-15T10:00:00.000Z", allDay: false },
      { uid: "b", title: "Follow up", start: "2030-01-16", allDay: true },
    ]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART:20300115T100000Z");
    expect(ics).toContain("SUMMARY:Tech Round\\, ABC");
    expect(ics).toContain("DTSTART;VALUE=DATE:20300116");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});
