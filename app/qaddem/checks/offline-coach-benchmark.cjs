const assert = require("node:assert/strict");
const { OfflineCoachClient } = require("./apps/core/dist/ai-coach/offline-coach-client.js");

const cases = [
  {
    name: "English", language: "en",
    cvText: "Platform engineer with PostgreSQL backup and recovery experience.\nDeployed services with Docker.",
    postingText: "Run PostgreSQL backups and verify restore tests.\nOperate Kubernetes in production.",
  },
  {
    name: "Arabic", language: "ar",
    cvText: "مهندس أنظمة. أدرت نسخ PostgreSQL الاحتياطية واختبرت استعادتها.\nنشرت خدمات باستخدام Docker.",
    postingText: "المهام تشمل إدارة النسخ الاحتياطية لقواعد PostgreSQL.\nيشترط تشغيل حاويات Kubernetes في بيئة الإنتاج.",
  },
  {
    name: "Mixed English and Arabic", language: "ar",
    cvText: "Systems engineer. Wrote PostgreSQL backup and restore scripts in Python.\nMaintained Docker images.",
    postingText: "مهندس منصات لديه خبرة في PostgreSQL وDocker.\nيتطلب إدارة Kubernetes ومتابعة استقرار الخدمات.",
  },
];

async function benchmark() {
  const model = new OfflineCoachClient();
  assert.equal((await model.availability()).offline, "READY");
  for (const input of cases) {
    const start = performance.now();
    const result = await model.analyze(input);
    assert.ok(result.strengths.some(text => text.includes("PostgreSQL")), input.name);
    assert.ok(result.missingSkills.some(text => text.includes("Kubernetes")), input.name);
    assert.ok(result.keywords.every(term => input.postingText.includes(term)), input.name);
    for (const item of result.evidence) {
      assert.ok((item.source === "CV" ? input.cvText : input.postingText).includes(item.quote), input.name);
    }
    if (input.language === "ar") {
      assert.ok(result.strengths.some(text => /\p{Script=Arabic}/u.test(text)), input.name);
      assert.ok(result.missingSkills.some(text => /\p{Script=Arabic}/u.test(text)), input.name);
    }
    console.log(input.name + " model check passed in " + Math.round(performance.now() - start) + " ms.");
  }
}

benchmark().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
