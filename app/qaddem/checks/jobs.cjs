const assert = require("node:assert/strict");
const { createHash, randomUUID } = require("node:crypto");
const { Database } = require("./apps/core/dist/database.js");
const { JobsService } = require("./apps/core/dist/jobs/jobs.service.js");
const { JobsWorker } = require("./apps/core/dist/jobs/jobs.worker.js");
const { DocumentProcessor } = require("./apps/core/dist/jobs/document-processor.js");
const { LocalObjectStorage } = require("./apps/core/dist/documents/local-object-storage.js");
const { AiCoachService } = require("./apps/core/dist/ai-coach/ai-coach.service.js");
const { KeywordCoachClient, matchInputHash } = require("./apps/core/dist/ai-coach/coach-client.js");
const { OfflineCoachClient } = require("./apps/core/dist/ai-coach/offline-coach-client.js");
const { MatchProcessor } = require("./apps/core/dist/ai-coach/match-processor.js");

async function verify() {
  const db = new Database();
  const jobs = new JobsService(db);
  const storage = new LocalObjectStorage();
  const offline = new OfflineCoachClient();
  const matchProcessor = new MatchProcessor(db, new KeywordCoachClient(), offline);
  const worker = new JobsWorker(jobs, new DocumentProcessor(db, storage), matchProcessor);
  const coach = new AiCoachService(db, offline);
  const pdf = Buffer.from(fixtures["synthetic-cv"], "base64");
  const staleResult = { checksum: "stale", status: "READY", text: "stale" };
  try {
    const owner = await db.owner.findUniqueOrThrow({ where: { singleton: 1 }, select: { id: true } });
    const document = await db.document.create({
      data: { ownerId: owner.id, title: "Queue recovery fixture", versions: {
        create: { revision: 1, filename: "recovery.pdf", size: pdf.length, status: "STORED" },
      } },
      include: { versions: true },
    });
    const versionId = document.versions[0].id;
    await db.$transaction(async tx => {
      assert.equal((await jobs.enqueue(tx, owner.id, versionId)).count, 1);
      assert.equal((await jobs.enqueue(tx, owner.id, versionId)).count, 0);
    });
    const claims = (await Promise.all([jobs.claim(), jobs.claim()])).filter(Boolean);
    assert.equal(claims.length, 1);
    const first = claims[0];
    assert.equal(first.documentVersionId, versionId);
    assert.equal(first.attempts, 1);
    assert.deepEqual(await jobs.list(randomUUID()), []);
    await assert.rejects(jobs.retry(randomUUID(), first.id), error => error.status === 404);
    await assert.rejects(db.$executeRaw`UPDATE "Job" SET "ownerId" = "ownerId" WHERE "id" = ${first.id}::uuid`);
    await assert.rejects(db.$executeRaw`DELETE FROM "Job" WHERE "id" = ${first.id}::uuid`);

    // A stopped process loses its lease. A different claim fences its stale result.
    await db.job.update({ where: { id: first.id }, data: { leaseExpiresAt: new Date(0) } });
    const second = await jobs.claim();
    assert.equal(second.id, first.id);
    assert.equal(second.attempts, 2);
    assert.notEqual(second.leaseToken, first.leaseToken);
    assert.equal((await jobs.succeed(first, staleResult)).count, 0);
    assert.equal((await jobs.fail(first)).count, 0);
    await jobs.fail(second);
    assert.equal(await jobs.claim(), undefined, "retry must wait for backoff");
    await db.job.update({ where: { id: first.id }, data: { availableAt: new Date(0) } });
    await worker.runOnce(); // Missing object causes the third processing attempt to fail.
    let row = await db.job.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(row.status, "FAILED");
    assert.equal(row.attempts, 3);
    assert.equal(row.failure, "PROCESSING_FAILED");
    assert.equal(await jobs.claim(), undefined);

    await jobs.retry(owner.id, first.id);
    // Simulate failure of the final leased attempt during a second processing cycle.
    await db.job.update({ where: { id: first.id }, data: { attempts: 2 } });
    const finalClaim = await jobs.claim();
    await db.job.update({ where: { id: first.id }, data: { leaseExpiresAt: new Date(0) } });
    assert.equal(finalClaim.attempts, 3);
    assert.equal(await jobs.claim(), undefined);
    row = await db.job.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(row.status, "FAILED");
    assert.equal(row.failure, "LEASE_EXPIRED");
    assert.equal((await jobs.succeed(finalClaim, staleResult)).count, 0);

    await storage.put(versionId, pdf);
    await jobs.retry(owner.id, first.id);
    await worker.runOnce();
    row = await db.job.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(row.status, "SUCCEEDED");
    assert.equal(row.attempts, 1);
    assert.equal(row.checksum, createHash("sha256").update(pdf).digest("hex"));
    assert.equal(await jobs.claim(), undefined);
    assert.equal(await db.job.count({ where: { documentVersionId: versionId } }), 1);
    assert.equal(row.extractionStatus, "READY");
    assert.ok(row.extractedText.includes("مهندس برمجيات"));
    const nonTextVersions = [];
    for (const [name, bytes, expected] of [
      ["scanned", Buffer.from(fixtures["synthetic-scan"], "base64"), "NO_TEXT"],
      ["malformed", Buffer.from("%PDF-1.4\n%%EOF\n"), "INVALID_PDF"],
    ]) {
      const fixture = await db.document.create({
        data: { ownerId: owner.id, title: name, versions: {
          create: { revision: 1, filename: name + ".pdf", size: bytes.length, status: "STORED" },
        } }, include: { versions: true },
      });
      const id = fixture.versions[0].id;
      nonTextVersions.push(id);
      await storage.put(id, bytes);
      await db.$transaction(tx => jobs.enqueue(tx, owner.id, id));
      await worker.runOnce();
      const result = await db.job.findUniqueOrThrow({ where: { documentVersionId: id } });
      assert.equal(result.status, "SUCCEEDED");
      assert.equal(result.attempts, 1);
      assert.equal(result.extractionStatus, expected);
      assert.equal(result.extractedText, null);
    }
    console.log("Scanned and malformed PDFs produce distinct terminal extraction statuses.");
    console.log("Atomic claims, bounded retries, lease recovery, replay fencing, ownership and failed-job retry verified.");

    const shortResult = await new KeywordCoachClient().analyze({
      cvText: "SQL\nRust", postingText: "SQL\nRust",
    });
    assert.ok(shortResult.strengths.includes("sql"));
    assert.deepEqual(new Set(shortResult.evidence.map(item => item.source)), new Set(["CV", "POSTING"]));

    const exactEvidence = await new KeywordCoachClient().analyze({
      cvText: "NoSQL experience in a different role.\nUsed SQL and Node.js.",
      postingText: "Requires SQL and Node.js.",
    });
    assert.ok(exactEvidence.evidence.some(item => item.source === "CV" && item.quote === "Used SQL and Node.js."));
    assert.ok(!exactEvidence.evidence.some(item => item.source === "CV" && item.quote.includes("NoSQL")));

    const application = await db.application.create({
      data: {
        ownerId: owner.id, company: "Synthetic AI", role: "Platform Engineer",
        postingRevisions: { create: { revision: 1, text: "PostgreSQL and Kubernetes engineer with Docker experience." } },
      },
      include: { postingRevisions: true },
    });
    for (const cvVersionId of nonTextVersions) {
      await assert.rejects(
        coach.request(owner.id, { applicationId: application.id, cvVersionId }),
        error => error.status === 409,
      );
    }
    const posting = application.postingRevisions[0];
    const oldModel = "previous-fixture-model";
    const oldPrompt = "previous-fixture-prompt";
    const historical = await db.matchAnalysis.create({
      data: {
        ownerId: owner.id, applicationId: application.id, cvVersionId: versionId, postingRevisionId: posting.id,
        model: oldModel, promptVersion: oldPrompt,
        inputHash: matchInputHash(row.extractedText, posting.text, oldModel, oldPrompt),
        result: shortResult, completedAt: new Date(),
        job: { create: { ownerId: owner.id, kind: "MATCH_ANALYSIS", status: "SUCCEEDED" } },
      },
    });
    const firstRequest = await coach.request(owner.id, { applicationId: application.id, cvVersionId: versionId });
    assert.notEqual(firstRequest.match.id, historical.id);
    assert.equal(firstRequest.created, true);
    assert.deepEqual((await coach.get(owner.id, historical.id)).result, shortResult);
    assert.equal((await coach.get(owner.id, historical.id)).mode, "SIMULATION");
    assert.equal((await coach.get(owner.id, historical.id)).language, null);
    assert.equal(firstRequest.reused, false);
    assert.equal(firstRequest.match.status, "QUEUED");
    assert.equal(firstRequest.match.postingRevision, 1);
    assert.equal(firstRequest.match.result, null);
    const matchJobCount = await db.job.count({ where: { matchAnalysisId: firstRequest.match.id, kind: "MATCH_ANALYSIS" } });
    assert.equal(matchJobCount, 1);
    const repeated = await coach.request(owner.id, {
      applicationId: application.id, cvVersionId: versionId,
      postingRevisionId: application.postingRevisions[0].id,
    });
    assert.equal(repeated.reused, false);
    assert.equal(repeated.created, false);
    assert.equal(repeated.match.id, firstRequest.match.id);
    assert.equal(await db.job.count({ where: { matchAnalysisId: firstRequest.match.id } }), 1);
    assert.ok((await coach.list(owner.id, application.id)).some(match => match.id === firstRequest.match.id));
    assert.ok((await jobs.list(owner.id)).every(job => job.id !== firstRequest.match.id));
    await assert.rejects(coach.get(randomUUID(), firstRequest.match.id), error => error.status === 404);

    const firstClaim = await jobs.claim();
    assert.equal(firstClaim.kind, "MATCH_ANALYSIS");
    assert.equal(firstClaim.matchAnalysisId, firstRequest.match.id);
    assert.equal(firstClaim.documentVersionId, null);
    assert.equal(firstClaim.attempts, 1);
    // A stopped worker loses its lease. A later claim fences its stale result.
    await db.job.update({ where: { id: firstClaim.id }, data: { leaseExpiresAt: new Date(0) } });
    const secondClaim = await jobs.claim();
    assert.equal(secondClaim.id, firstClaim.id);
    assert.equal(secondClaim.attempts, 2);
    assert.notEqual(secondClaim.leaseToken, firstClaim.leaseToken);
    const originalFetch = global.fetch;
    let fetchCalls = 0;
    global.fetch = async () => { fetchCalls++; throw new Error("network disabled in fake coach check"); };
    let matchResult;
    try {
      matchResult = await matchProcessor.process(secondClaim);
    } finally {
      global.fetch = originalFetch;
    }
    assert.equal(fetchCalls, 0, "Fake coach must not call the network");
    const staleMatchResult = { score: 0, strengths: ["stale"], missingSkills: [], keywords: [], evidence: [] };
    assert.equal((await jobs.succeedMatch(firstClaim, staleMatchResult)).count, 0);
    assert.equal((await coach.get(owner.id, firstRequest.match.id)).status, "RUNNING");
    assert.equal((await jobs.succeedMatch(secondClaim, matchResult)).count, 1);
    // Duplicate delivery after success cannot overwrite the stored result.
    assert.equal((await jobs.succeedMatch(secondClaim, staleMatchResult)).count, 0);
    const firstDone = await coach.get(owner.id, firstRequest.match.id);
    assert.equal(firstDone.status, "SUCCEEDED");
    assert.equal(firstDone.attempts, 2);
    assert.equal(firstDone.failure, null);
    assert.deepEqual(firstDone.result, matchResult);
    assert.deepEqual((await db.matchAnalysis.findUniqueOrThrow({ where: { id: firstRequest.match.id } })).result, matchResult);
    assert.ok(firstDone.completedAt);
    const completingSnapshot = {
      ...firstDone, createdAt: new Date(firstDone.createdAt), completedAt: null, result: null,
      cvVersion: { revision: firstDone.cvVersionRevision }, postingRevision: { revision: firstDone.postingRevision },
      job: { status: "SUCCEEDED", attempts: firstDone.attempts, failure: null },
    };
    const snapshotReader = new AiCoachService({ matchAnalysis: { findFirst: async () => completingSnapshot } }, offline);
    assert.equal((await snapshotReader.get(owner.id, firstDone.id)).status, "RUNNING");
    for (const item of matchResult.evidence) {
      assert.ok(["CV", "POSTING"].includes(item.source));
      assert.ok(item.quote.length <= 400);
    }
    assert.ok(Array.isArray(matchResult.strengths) && Array.isArray(matchResult.missingSkills) && Array.isArray(matchResult.keywords));
    const completedRepeat = await coach.request(owner.id, {
      applicationId: application.id, cvVersionId: versionId,
      postingRevisionId: application.postingRevisions[0].id,
    });
    assert.equal(completedRepeat.reused, true);
    assert.equal(completedRepeat.created, false);
    assert.equal(completedRepeat.match.id, firstRequest.match.id);
    assert.equal(await db.job.count({ where: { matchAnalysisId: firstRequest.match.id } }), 1);
    assert.equal(await db.matchAnalysis.count({ where: { applicationId: application.id } }), 2);

    // Changing the posting revision creates a distinct saved input while preserving the first result.
    const revised = await db.application.update({
      where: { id: application.id },
      data: { postingRevisions: { create: { revision: 2, text: "Python and Django developer with Redis experience." } } },
      include: { postingRevisions: { orderBy: { revision: "desc" } } },
    });
    const secondRequest = await coach.request(owner.id, { applicationId: application.id, cvVersionId: versionId });
    assert.equal(secondRequest.reused, false);
    assert.notEqual(secondRequest.match.id, firstRequest.match.id);
    assert.equal(secondRequest.match.postingRevision, 2);
    assert.equal(await db.job.count({ where: { matchAnalysisId: secondRequest.match.id } }), 1);
    const retained = await coach.get(owner.id, firstRequest.match.id);
    assert.equal(retained.postingRevision, 1);
    assert.deepEqual(retained.result, matchResult);
    assert.equal(revised.postingRevisions.length, 2);

    // Bounded failure, manual retry and worker recovery for a queued match job.
    const failingClaim = await jobs.claim();
    assert.equal(failingClaim.matchAnalysisId, secondRequest.match.id);
    await jobs.fail(failingClaim);
    await db.job.update({ where: { id: failingClaim.id }, data: { availableAt: new Date(0) } });
    const secondAttempt = await jobs.claim();
    assert.equal(secondAttempt.attempts, 2);
    await jobs.fail(secondAttempt);
    await db.job.update({ where: { id: secondAttempt.id }, data: { availableAt: new Date(0) } });
    const thirdAttempt = await jobs.claim();
    assert.equal(thirdAttempt.attempts, 3);
    await jobs.fail(thirdAttempt);
    assert.equal(await jobs.claim(), undefined);
    const failed = await coach.get(owner.id, secondRequest.match.id);
    assert.equal(failed.status, "FAILED");
    assert.equal(failed.attempts, 3);
    assert.equal(failed.failure, "PROCESSING_FAILED");
    assert.equal(failed.result, null);
    const failedRepeat = await coach.request(owner.id, { applicationId: application.id, cvVersionId: versionId });
    assert.equal(failedRepeat.reused, false);
    assert.equal(failedRepeat.created, false);
    assert.equal(failedRepeat.match.id, secondRequest.match.id);
    assert.equal(failedRepeat.match.status, "FAILED");
    assert.equal(await db.job.count({ where: { matchAnalysisId: secondRequest.match.id } }), 1);
    await coach.retry(owner.id, secondRequest.match.id);
    await assert.rejects(coach.retry(randomUUID(), secondRequest.match.id), error => error.status === 404);
    await assert.rejects(coach.retry(owner.id, firstRequest.match.id), error => error.status === 409);
    assert.equal((await coach.get(owner.id, secondRequest.match.id)).status, "QUEUED");
    await worker.runOnce();
    const recovered = await coach.get(owner.id, secondRequest.match.id);
    assert.equal(recovered.status, "SUCCEEDED");
    assert.equal(recovered.attempts, 1);
    assert.ok(recovered.result);

    const inputs = { applicationId: application.id, cvVersionId: versionId, postingRevisionId: posting.id };
    assert.deepEqual(await offline.availability(), { offline: "DISABLED", model: null });
    await assert.rejects(coach.request(owner.id, { ...inputs, mode: "OFFLINE", language: "ar" }), error => error.status === 409);
    process.env.QADDEM_OFFLINE_COACH = "1";
    const modelRequests = [];
    let transportState = "unavailable";
    global.fetch = async (url, options) => {
      if (url === "http://coach-model:8080/health") return new Response(null, { status: transportState === "unavailable" ? 503 : 200 });
      assert.equal(url, "http://coach-model:8080/v1/chat/completions");
      assert.equal(options.redirect, "error");
      const request = JSON.parse(options.body);
      assert.match(request.messages[0].content, /from ALLOWED_KEYWORDS/);
      assert.ok(request.response_format.schema.properties.keywords.items.enum.includes("Kubernetes"));
      assert.ok(request.messages[1].content.includes(posting.text));
      modelRequests.push(request);
      if (transportState === "timeout") throw options.signal.reason;
      if (transportState === "unavailable") return new Response(null, { status: 503 });
      const result = { keywords: transportState === "invalid"
        ? ["Unsupported requirement"] : ["PostgreSQL", "Kubernetes", "Unsupported requirement"] };
      return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
    };
    try {
      assert.equal((await offline.availability()).offline, "UNAVAILABLE");
      const offlineRequest = { ...inputs, mode: "OFFLINE", language: "ar" };
      const concurrent = await Promise.all([coach.request(owner.id, offlineRequest), coach.request(owner.id, offlineRequest)]);
      const jobMatch = concurrent[0].match.id;
      assert.equal(concurrent[1].match.id, jobMatch);
      assert.equal(concurrent.filter(request => request.created).length, 1);
      await worker.runOnce("DOCUMENT_EXTRACTION");
      assert.equal((await coach.get(owner.id, jobMatch)).status, "QUEUED");
      await worker.runOnce("MATCH_ANALYSIS");
      const failed = await coach.get(owner.id, jobMatch);
      assert.equal(failed.failure, "MODEL_UNAVAILABLE");
      assert.equal(failed.retryable, true);
      assert.equal(failed.attempts, 1);
      const keywordRequest = await coach.request(owner.id, { ...inputs, mode: "KEYWORDS", language: "ar" });
      assert.notEqual(keywordRequest.match.id, jobMatch);
      await worker.runOnce("MATCH_ANALYSIS");
      assert.equal((await coach.get(owner.id, keywordRequest.match.id)).status, "SUCCEEDED");
      assert.equal(modelRequests.length, 1, "Keyword comparison must not call the model");
      transportState = "ready";
      assert.equal((await offline.availability()).offline, "READY");
      await coach.retry(owner.id, jobMatch);
      await worker.runOnce("MATCH_ANALYSIS");
      const offlineDone = await coach.get(owner.id, jobMatch);
      assert.equal(offlineDone.mode, "OFFLINE");
      assert.equal(offlineDone.language, "ar");
      assert.equal(offlineDone.status, "SUCCEEDED");
      assert.deepEqual(offlineDone.result.keywords, ["PostgreSQL", "Kubernetes"]);
      assert.match(offlineDone.result.strengths.join(" "), /تتضمن.*PostgreSQL/u);
      assert.match(offlineDone.result.missingSkills.join(" "), /لم يظهر.*Kubernetes/u);
      assert.ok(row.extractedText.includes(offlineDone.result.evidence[0].quote));
      assert.equal(offlineDone.result.evidence[1].quote, posting.text);
      assert.equal((await coach.request(owner.id, offlineRequest)).reused, true);
      const english = await coach.request(owner.id, { ...offlineRequest, language: "en" });
      assert.notEqual(english.match.id, jobMatch);
      // An invented requirement must never reach result history.
      transportState = "invalid";
      const next = await db.postingRevision.create({
        data: { applicationId: application.id, revision: 3, text: posting.text + " Additional responsibilities." },
      });
      const invalid = await coach.request(owner.id, { ...offlineRequest, postingRevisionId: next.id });
      const englishClaim = await jobs.claim("MATCH_ANALYSIS");
      assert.equal(englishClaim.matchAnalysisId, english.match.id);
      await jobs.fail(englishClaim, "INPUT_UNAVAILABLE");
      await worker.runOnce("MATCH_ANALYSIS");
      const invalidDone = await coach.get(owner.id, invalid.match.id);
      assert.equal(invalidDone.failure, "INVALID_RESULT");
      assert.equal(invalidDone.retryable, false);
      assert.equal(invalidDone.result, null);
      await assert.rejects(coach.retry(owner.id, invalid.match.id), error => error.status === 409);
      const originalTimeout = AbortSignal.timeout;
      transportState = "timeout";
      AbortSignal.timeout = () => AbortSignal.abort(new DOMException("Synthetic timeout", "TimeoutError"));
      try {
        await assert.rejects(offline.analyze({
          cvText: row.extractedText, postingText: posting.text, language: "ar",
        }), error => error.failure === "MODEL_TIMEOUT");
      } finally {
        AbortSignal.timeout = originalTimeout;
      }
    } finally {
      global.fetch = originalFetch;
      delete process.env.QADDEM_OFFLINE_COACH;
    }
    console.log("Offline adapter simulation, outage, explicit keyword comparison, provenance, language, cache and evidence fencing verified.");

    // Deleting the application removes derived matches and queued match jobs.
    const matchIds = (await coach.list(owner.id, application.id)).map(match => match.id);
    await db.application.delete({ where: { id: application.id } });
    assert.equal(await db.matchAnalysis.count({ where: { id: { in: matchIds } } }), 0);
    assert.equal(await db.job.count({ where: { matchAnalysisId: { in: matchIds } } }), 0);
    console.log("Fake match queue, lease fencing, reuse, posting revision history, retry recovery, ownership and cascade verified without network calls.");
  } finally {
    await db.$disconnect();
  }
}
verify();
