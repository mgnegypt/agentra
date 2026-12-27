# مكتب الوكلاء (Agent Office) — `mgnegypt/agentra`

شركة افتراضية **3D** تعرض الشغل الحقيقي اللي بيتم على GitHub لحظة بلحظة (بعد تشغيل GitHub Actions): كل حركة، مهمة، اجتماع، أو موظف جديد مصدره Issue أو Comment أو PR أو Workflow Run حقيقي.

- **رابط المكتب المباشر:** https://mgnegypt.github.io/agentra/
- **المالك (CEO):** محمود نصار
- **الهوية:** MGN Studio (`#19171b` / `#252628` / `#d29f22` / `#5d0018` / `#f2ead8`) مع خطوط `Amiri` و`IBM Plex Sans Arabic`.

---

## التشغيل من موبايل Android فقط (من غير PC ولا VPS)

### 1. فتح مهمة جديدة
1. افتح تبويب **Issues** في الريبو → **New issue** → اختر **مهمة جديدة (Task)**.
2. اكتب الهدف ومعايير القبول ونطاق الملفات المسموح تعديلها.
3. سيبدأ الوكيل بإضافة تعليق يحتوي البروتوكول:
   ````markdown
   ```office
   {"agent":"dev-1","action":"start","note":"بدأت تنفيذ المهمة","proof":null}
   ```
   ````
4. خلال دقيقة أو أكثر يشتغل `Deploy Pages` تلقائياً ويحدّث `snapshot.json`، والمتصفح يقرأه كل **30 ثانية**.

### 2. فتح اجتماع فريق
1. افتح **New issue** → اختر **اجتماع فريق (Meeting)** (يحمل label `meeting`).
2. اكتب السؤال وأسماء المشاركين (بحد أقصى 4).
3. كل مشارك يرد بمداخلة `action: "say"`، ويغلقه `manager` بمحضر (القرار، السبب، المهام الناتجة).

### 3. مراجعة PR ودمجه من الموبايل
1. افتح **Pull Requests** → اختر الـ PR.
2. افتح تبويب **Checks** وتأكد من نجاح `CI`.
3. نزّل artifact باسم `mobile-screenshots` لمراجعة شكل الصفحة على مقاس Android.
4. لو كل شيء تمام، اضغط **Merge pull request** (الدمج للمالك فقط).

### 4. التبديل للعرض الثنائي الأبعاد
اضغط زر **«قائمة»** في أعلى الشاشة لعرض الفريق والاجتماعات والمهام والإحصائيات بشكل نصي سريع (ويفتح تلقائياً إذا كان WebGL غير متاح على الجهاز).

---

## رسالة التسليم لـ Muse
> انت المشغّل لشركة `mgnegypt/agentra`. اقرأ `AGENTS.md` و`.agents/agents/`. ابدأ كـ `manager`: حوّل طلبي لـ Issues، ووزّعها على وكلاء فرعيين (بحد أقصى 4)، وسجّل كل خطوة بتعليق `office` فيه دليل حقيقي.

---

## هيكل المشروع
```text
.agents/agents/           # تعريفات الفريق (manager, hr, dev, designer, qa)
.github/ISSUE_TEMPLATE/   # قوالب task.yml و meeting.yml
.github/workflows/        # ci.yml (على PR) و deploy.yml (نشر Pages)
src/data/                 # الأنواع والبروتوكول وقارئ snapshot.json
src/scene/                # مشهد Three.js (6 غرف، اللوحة الذهبية، الشخصيات)
src/ui/                   # الـ bottom sheet وعرض القائمة 2D والاجتماعات
scripts/snapshot.ts       # جمع أحداث GitHub والتحقق من الأدلة والصلاحيات
tests/                    # اختبارات Vitest و Playwright بمقاس Android
AGENTS.md                 # دليل التشغيل والأمان للمشغّل
```

## الأوامر (تعمل تلقائياً على GitHub Actions)
- `npm run snapshot` — بناء `public/snapshot.json` من GitHub API
- `npm run lint` — فحص ESLint الصارم
- `npm run typecheck` — فحص TypeScript (`strict: true`)
- `npm run test` — اختبارات الوحدة (`vitest`)
- `npm run build` — بناء نسخة الإنتاج (`vite build`)
- `npm run test:e2e` — اختبار Playwright على مقاس Android وحفظ screenshots
