import type { Priority } from "../types";

export interface SkillEntry {
  skill: string;
  match: RegExp;
  hours: number;
  topics: { title: string; weight: Priority }[];
  questions: { question: string; sampleAnswer: string; type: "Technical" | "Behavioral" | "Scenario" }[];
  scenarios: { question: string; approach: string }[];
  coding: { title: string; problem: string; solution: string; language: string }[];
  resources: { title: string; url: string }[];
}

/**
 * Curated knowledge base for manual (no-AI) preparation mode.
 * Focused on SDET / QA automation, with general engineering & behavioural entries
 * so it is still useful for other roles.
 */
export const KNOWLEDGE: SkillEntry[] = [
  {
    skill: "Java",
    match: /\bjava\b(?!script)/i,
    hours: 4,
    topics: [
      { title: "Java Collections (List, Set, Map, HashMap internals)", weight: "High" },
      { title: "Java OOP & SOLID in test frameworks", weight: "Medium" },
      { title: "Java Streams & Lambdas", weight: "Medium" },
    ],
    questions: [
      {
        question: "How does HashMap work internally, and what changed in Java 8?",
        sampleAnswer:
          "HashMap stores entries in an array of buckets indexed by hash(key) & (n-1). Collisions chain in a linked list; since Java 8 a bucket converts to a red-black tree once it holds more than 8 entries (and capacity ≥ 64), giving O(log n) worst-case lookups. It resizes (doubles) at the 0.75 load factor. Keys need consistent equals()/hashCode().",
        type: "Technical",
      },
      {
        question: "Where have you applied OOP principles in your automation framework?",
        sampleAnswer:
          "Encapsulation in Page Objects (locators private, behaviour exposed as methods), inheritance via a BasePage/BaseTest for shared setup, polymorphism via a WebDriver factory returning browser-specific drivers behind one interface, and abstraction by hiding wait/retry logic in utility layers.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [
      {
        title: "Count character frequency",
        problem: "Given a string, return the count of each character, preserving first-seen order.",
        solution:
          'Map<Character, Integer> freq = new LinkedHashMap<>();\nfor (char c : s.toCharArray()) freq.merge(c, 1, Integer::sum);\nreturn freq;',
        language: "java",
      },
      {
        title: "Find duplicates with Streams",
        problem: "Return the duplicate elements of a List<String>.",
        solution:
          "Set<String> seen = new HashSet<>();\nreturn list.stream().filter(x -> !seen.add(x)).collect(Collectors.toSet());",
        language: "java",
      },
    ],
    resources: [
      { title: "Java Collections tutorial (Oracle)", url: "https://docs.oracle.com/javase/tutorial/collections/" },
      { title: "Baeldung – Java HashMap guide", url: "https://www.baeldung.com/java-hashmap" },
    ],
  },
  {
    skill: "Selenium",
    match: /selenium|webdriver/i,
    hours: 4,
    topics: [
      { title: "Selenium Framework Architecture (POM, factories, config)", weight: "High" },
      { title: "Waits & synchronisation (explicit vs implicit vs fluent)", weight: "High" },
      { title: "Selenium Grid & parallel execution", weight: "Medium" },
    ],
    questions: [
      {
        question: "Walk me through the architecture of the Selenium framework you built.",
        sampleAnswer:
          "Layered: test layer (TestNG/JUnit tests, data providers) → page layer (Page Objects / components) → core layer (DriverFactory with ThreadLocal<WebDriver>, config reader, wait utils, reporting via Extent/Allure, retry analyzer). Environment config comes from properties/env vars, tests run in parallel on Grid/containers in CI, failures capture screenshots and logs.",
        type: "Technical",
      },
      {
        question: "How do you handle flaky tests?",
        sampleAnswer:
          "First classify the cause (timing, test data, environment, real product bug). Replace sleeps with explicit waits on the right condition, isolate test data, make tests independent, quarantine and track flaky tests, and only use retries as a reported safety net — never to hide failures.",
        type: "Technical",
      },
    ],
    scenarios: [
      {
        question: "An element is visible but click() throws ElementClickInterceptedException in CI only. What do you do?",
        approach:
          "Reproduce with CI viewport/headless settings, capture screenshot at failure, check overlays/spinners/sticky headers, wait for the overlay to disappear or element to be clickable, scroll into view; avoid JS click unless the overlay is a known non-functional element.",
      },
    ],
    coding: [
      {
        title: "Thread-safe DriverFactory",
        problem: "Write a DriverFactory supporting parallel tests.",
        solution:
          "public final class DriverFactory {\n  private static final ThreadLocal<WebDriver> DRIVER = new ThreadLocal<>();\n  public static WebDriver get() { return DRIVER.get(); }\n  public static void init(String browser) {\n    DRIVER.set(switch (browser) {\n      case \"firefox\" -> new FirefoxDriver();\n      default -> new ChromeDriver();\n    });\n  }\n  public static void quit() { if (DRIVER.get() != null) { DRIVER.get().quit(); DRIVER.remove(); } }\n}",
        language: "java",
      },
    ],
    resources: [
      { title: "Selenium documentation", url: "https://www.selenium.dev/documentation/" },
      { title: "Selenium – Page Object Models", url: "https://www.selenium.dev/documentation/test_practices/encouraged/page_object_models/" },
    ],
  },
  {
    skill: "Playwright",
    match: /playwright/i,
    hours: 3,
    topics: [
      { title: "Playwright Locators and Fixtures", weight: "High" },
      { title: "Auto-waiting, web-first assertions & tracing", weight: "Medium" },
      { title: "Playwright API testing & network mocking", weight: "Medium" },
    ],
    questions: [
      {
        question: "How are Playwright fixtures different from beforeEach hooks?",
        sampleAnswer:
          "Fixtures are on-demand, composable and typed: a test only gets the fixtures it requests, setup/teardown live together around `use()`, they can be worker- or test-scoped, and they can depend on other fixtures. Hooks run for every test in scope regardless of need.",
        type: "Technical",
      },
      {
        question: "Which locator strategy do you prefer in Playwright and why?",
        sampleAnswer:
          "User-facing locators — getByRole, getByLabel, getByText, then getByTestId — because they mirror how users perceive the page and survive DOM refactors. Locators are lazy and strict, and combined with auto-waiting and expect(locator) assertions they remove most explicit waits.",
        type: "Technical",
      },
    ],
    scenarios: [
      {
        question: "Tests need a logged-in user but login takes 10s. How do you speed this up?",
        approach:
          "Authenticate once in a setup project, save storageState to a file, and reuse it via `use: { storageState }`; use API login where possible; keep per-worker accounts for parallel isolation.",
      },
    ],
    coding: [
      {
        title: "Custom fixture for a logged-in page",
        problem: "Create a fixture `adminPage` that provides a page already authenticated as admin.",
        solution:
          "export const test = base.extend<{ adminPage: Page }>({\n  adminPage: async ({ browser }, use) => {\n    const ctx = await browser.newContext({ storageState: 'auth/admin.json' });\n    const page = await ctx.newPage();\n    await use(page);\n    await ctx.close();\n  },\n});",
        language: "typescript",
      },
    ],
    resources: [
      { title: "Playwright – Locators", url: "https://playwright.dev/docs/locators" },
      { title: "Playwright – Fixtures", url: "https://playwright.dev/docs/test-fixtures" },
    ],
  },
  {
    skill: "REST Assured",
    match: /rest[\s-]?assured/i,
    hours: 3,
    topics: [
      { title: "REST Assured API Validation (status, body, schema)", weight: "High" },
      { title: "Request/response specifications & auth (OAuth2, tokens)", weight: "Medium" },
    ],
    questions: [
      {
        question: "How do you structure a REST Assured API test suite?",
        sampleAnswer:
          "Shared RequestSpecification (base URI, headers, auth, logging filters), POJOs for payload (de)serialisation, a client/service layer per resource, JSON schema validation for contracts, Hamcrest assertions on fields, test data builders, and environment config via properties. Tests are tagged for smoke/regression in CI.",
        type: "Technical",
      },
    ],
    scenarios: [
      {
        question: "The API returns 200 but the payload is subtly wrong after a deploy. How would your tests catch this?",
        approach:
          "JSON schema validation for structure, explicit field/type assertions, contract tests (e.g. Pact) between services, and comparing responses with DB state for critical fields.",
      },
    ],
    coding: [
      {
        title: "Validate a GET response",
        problem: "Assert GET /users/2 returns 200, id = 2 and matches a JSON schema.",
        solution:
          'given().spec(reqSpec)\n.when().get("/users/2")\n.then().statusCode(200)\n  .body("data.id", equalTo(2))\n  .body(matchesJsonSchemaInClasspath("schemas/user.json"));',
        language: "java",
      },
    ],
    resources: [{ title: "REST Assured usage guide", url: "https://github.com/rest-assured/rest-assured/wiki/Usage" }],
  },
  {
    skill: "API Testing",
    match: /\bapi\b|rest(ful)?\b|postman|graphql/i,
    hours: 2,
    topics: [{ title: "API testing fundamentals (HTTP methods, status codes, idempotency, contract testing)", weight: "Medium" }],
    questions: [
      {
        question: "What would you test for a POST /orders endpoint?",
        sampleAnswer:
          "Happy path (201 + Location/body), validation (400 for missing/invalid fields), auth (401/403), idempotency/duplicate submission, boundary values, large payloads, concurrency, response schema, side effects in DB/events, and performance under load.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [],
    resources: [{ title: "MDN – HTTP response status codes", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status" }],
  },
  {
    skill: "Jenkins / CI/CD",
    match: /jenkins|ci\/cd|\bci\b|github actions|gitlab|azure devops|pipeline/i,
    hours: 2,
    topics: [{ title: "Jenkins CI/CD Integration (pipelines, parallel stages, reporting)", weight: "Medium" }],
    questions: [
      {
        question: "How do you integrate your automation suite into a CI/CD pipeline?",
        sampleAnswer:
          "Declarative Jenkinsfile (or GitHub Actions) with stages: checkout → build → unit → deploy to test env → smoke → regression in parallel shards. Tests run headless in containers, publish JUnit/Allure reports and artifacts, notify Slack, and quality gates block promotion on failures.",
        type: "Technical",
      },
    ],
    scenarios: [
      {
        question: "Your regression suite takes 3 hours in CI. How do you bring it under 30 minutes?",
        approach:
          "Profile slowest tests, push checks down the pyramid (API/unit), parallelise with sharding/Grid/containers, remove redundant UI coverage, use API setup instead of UI setup, and split smoke (every commit) vs full regression (nightly).",
      },
    ],
    coding: [
      {
        title: "Parallel test stage (Jenkinsfile)",
        problem: "Run UI and API suites in parallel and publish JUnit results.",
        solution:
          "stage('Tests') {\n  parallel {\n    stage('API') { steps { sh 'mvn test -Dgroups=api' } }\n    stage('UI')  { steps { sh 'mvn test -Dgroups=ui' } }\n  }\n  post { always { junit '**/surefire-reports/*.xml' } }\n}",
        language: "groovy",
      },
    ],
    resources: [{ title: "Jenkins – Pipeline syntax", url: "https://www.jenkins.io/doc/book/pipeline/syntax/" }],
  },
  {
    skill: "Appium",
    match: /appium|mobile (automation|testing)/i,
    hours: 3,
    topics: [{ title: "Appium architecture, capabilities & mobile locators", weight: "High" }],
    questions: [
      {
        question: "Explain the Appium architecture.",
        sampleAnswer:
          "Client libraries send W3C WebDriver commands to the Appium server, which routes them to a platform driver (UiAutomator2/Espresso for Android, XCUITest for iOS) that executes on the device/emulator. Capabilities define platform, device, app and automation name.",
        type: "Technical",
      },
    ],
    scenarios: [{ question: "Tests pass on emulators but fail on real devices. How do you investigate?", approach: "Compare OS versions, screen sizes, permissions dialogs, network conditions and timing; collect device logs/videos; use device farms to reproduce; make locators resolution-independent." }],
    coding: [],
    resources: [{ title: "Appium documentation", url: "https://appium.io/docs/en/latest/" }],
  },
  {
    skill: "TestNG / JUnit / Cucumber",
    match: /testng|junit|cucumber|bdd|gherkin/i,
    hours: 1.5,
    topics: [{ title: "Test runners & BDD (TestNG listeners, data providers, Cucumber hooks)", weight: "Medium" }],
    questions: [
      {
        question: "How do you run the same test with multiple data sets in TestNG?",
        sampleAnswer:
          "Use @DataProvider returning Object[][] (or Iterator<Object[]>), optionally parallel=true, and bind it with @Test(dataProvider = \"name\"). Data can come from JSON/Excel/DB via a reader utility.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [],
    resources: [{ title: "TestNG documentation", url: "https://testng.org/" }],
  },
  {
    skill: "SQL",
    match: /\bsql\b|database|mysql|postgres|oracle/i,
    hours: 1.5,
    topics: [{ title: "SQL for test validation (joins, group by, window functions)", weight: "Medium" }],
    questions: [
      {
        question: "Write a query to find the second-highest salary.",
        sampleAnswer: "SELECT MAX(salary) FROM employees WHERE salary < (SELECT MAX(salary) FROM employees); — or DENSE_RANK() OVER (ORDER BY salary DESC) = 2.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [],
    resources: [{ title: "SQLBolt interactive lessons", url: "https://sqlbolt.com/" }],
  },
  {
    skill: "Performance Testing",
    match: /jmeter|gatling|k6|performance|load test/i,
    hours: 2,
    topics: [{ title: "Performance testing (load vs stress vs soak, key metrics)", weight: "Medium" }],
    questions: [
      {
        question: "Which metrics do you track in a load test?",
        sampleAnswer: "Throughput (RPS), latency percentiles (p50/p95/p99), error rate, concurrency, and server-side CPU/memory/DB metrics — judged against agreed SLOs.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [],
    resources: [{ title: "Grafana k6 docs", url: "https://grafana.com/docs/k6/latest/" }],
  },
  {
    skill: "Docker / Cloud",
    match: /docker|kubernetes|k8s|aws|azure|gcp|cloud/i,
    hours: 1.5,
    topics: [{ title: "Containers & cloud for test infrastructure", weight: "Low" }],
    questions: [
      {
        question: "How have you used Docker in test automation?",
        sampleAnswer: "Running Selenium Grid / browsers in containers, spinning up dependent services with docker-compose for integration tests, and building reproducible CI test images.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [],
    resources: [{ title: "Docker – Get started", url: "https://docs.docker.com/get-started/" }],
  },
  {
    skill: "JavaScript / TypeScript",
    match: /javascript|typescript|\bnode(\.js)?\b|\bjs\b|\bts\b/i,
    hours: 2,
    topics: [{ title: "JavaScript/TypeScript async (promises, async/await)", weight: "Medium" }],
    questions: [
      {
        question: "Why do Playwright/Cypress tests need async/await handling?",
        sampleAnswer: "Browser actions are asynchronous; without awaiting each promise, steps race ahead of the browser. Missing awaits cause flaky, out-of-order failures; lint rules like no-floating-promises help.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [
      {
        title: "Retry an async function",
        problem: "Write retry(fn, attempts) that retries a failing async function.",
        solution:
          "async function retry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {\n  let last: unknown;\n  for (let i = 0; i < attempts; i++) {\n    try { return await fn(); } catch (e) { last = e; }\n  }\n  throw last;\n}",
        language: "typescript",
      },
    ],
    resources: [{ title: "MDN – async/await", url: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Async_JS/Promises" }],
  },
  {
    skill: "Python",
    match: /python|pytest/i,
    hours: 2,
    topics: [{ title: "Python & pytest (fixtures, parametrize)", weight: "Medium" }],
    questions: [
      {
        question: "What are pytest fixtures and scopes?",
        sampleAnswer: "Functions decorated with @pytest.fixture providing setup/teardown via yield; scope can be function, class, module, package or session; tests request them by argument name.",
        type: "Technical",
      },
    ],
    scenarios: [],
    coding: [],
    resources: [{ title: "pytest documentation", url: "https://docs.pytest.org/" }],
  },
];

/** Round-specific additions — always included based on the interview round. */
export const ROUND_GUIDANCE: { match: RegExp; topics: { title: string; weight: Priority }[]; questions: SkillEntry["questions"] }[] = [
  {
    match: /manager|director|lead/i,
    topics: [
      { title: "Test strategy & quality metrics (coverage, escape rate, flakiness)", weight: "High" },
      { title: "Leading & mentoring a QA team", weight: "Medium" },
    ],
    questions: [
      {
        question: "How would you define the test strategy for a new product?",
        sampleAnswer:
          "Understand risks and business-critical flows, set the test pyramid (unit/API/UI ratios), define environments and test data, choose tooling, agree entry/exit criteria and quality metrics, and integrate everything into CI with fast feedback.",
        type: "Behavioral",
      },
      {
        question: "Tell me about a time you disagreed with a developer or manager about releasing.",
        sampleAnswer:
          "Use STAR: describe the risk you found with data (defect severity, affected users), the options you proposed (fix, feature flag, release with known issue), how you reached a decision together, and the measurable outcome.",
        type: "Behavioral",
      },
    ],
  },
  {
    match: /hr|culture|behaviou?ral/i,
    topics: [{ title: "Behavioural stories (STAR) & compensation discussion", weight: "High" }],
    questions: [
      {
        question: "Why are you looking for a change?",
        sampleAnswer: "Keep it positive and forward-looking: the scope/growth this role offers that matches your goals, not complaints about the current employer.",
        type: "Behavioral",
      },
    ],
  },
  {
    match: /screen|recruiter|applied/i,
    topics: [{ title: "Elevator pitch & role-fit summary", weight: "High" }],
    questions: [
      {
        question: "Tell me about yourself.",
        sampleAnswer: "90 seconds: current role and years of experience, 2–3 highlights with impact numbers relevant to this JD, and why this role is the logical next step.",
        type: "Behavioral",
      },
    ],
  },
  {
    match: /assess|coding|test|technical/i,
    topics: [{ title: "Hands-on coding practice (strings, arrays, maps)", weight: "High" }],
    questions: [],
  },
];

export const GENERIC_CODING = [
  {
    title: "Reverse words in a sentence",
    problem: "Reverse the order of words in a sentence, collapsing extra spaces.",
    solution: 'String[] w = s.trim().split("\\\\s+");\nCollections.reverse(Arrays.asList(w));\nreturn String.join(" ", w);',
    language: "java",
  },
  {
    title: "Check for balanced brackets",
    problem: "Return true if a string of ()[]{} brackets is balanced.",
    solution:
      "Deque<Character> st = new ArrayDeque<>();\nfor (char c : s.toCharArray()) {\n  if (\"([{\".indexOf(c) >= 0) st.push(c);\n  else if (st.isEmpty() || \"([{\".indexOf(st.pop()) != \")]}\".indexOf(c)) return false;\n}\nreturn st.isEmpty();",
    language: "java",
  },
];
