/**
 * EL D5LA2 - AI Games Engine (Gemini API + Offline Fallback)
 * 1) حكم ذكي للعبة أوتوبيس كومبليت (يتحقق من المعنى الفعلي وليس الحرف فقط)
 * 2) مولّد أسئلة وتحديات لا نهائي باللهجة المصرية (تحدي أو صراحة / حرب المعرفة / إجابة الجمهور)
 */
(function () {
  const DEFAULT_MODEL = 'gemini-2.0-flash';

  function getApiKey() {
    return (
      window.GEMINI_API_KEY ||
      localStorage.getItem('eld5la2_gemini_key') ||
      ''
    ).trim();
  }

  function normalizeArabic(str) {
    if (!str) return '';
    return str
      .toString()
      .trim()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\u064B-\u065F]/g, '');
  }

  async function callGemini(promptText) {
    const apiKey = getApiKey();
    if (!apiKey) {
      throw new Error('NO_API_KEY');
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json'
        }
      })
    });
    if (!res.ok) {
      throw new Error(`GEMINI_HTTP_${res.status}`);
    }
    const data = await res.json();
    const rawText =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return JSON.parse(rawText);
  }

  // بنك احتياطي محلي سريع لو النت فصل أو مفيش مفتاح API
  const FALLBACK_DATA = {
    truth: [
      'إيه أكتر موقف محرج حصلّك قدام ناس ومقدرتش تنساه؟',
      'مين أكتر شخص بتحكي له أسرارك من غير ما تخاف؟',
      'إيه الكذبة اللي كدبتها ومحدش اكتشفها لحد دلوقتي؟',
      'لو معاك 24 ساعة تعيشهم في أي بلد في العالم، هتختار فين وليه؟',
      'إيه أكتر صفة فيك نفسك تغيّرها فوراً؟',
      'آخر مرة عيّطت فيها كانت إمتى وبسبب إيه؟',
      'إيه القرار اللي ندمت عليه فعلاً في حياتك؟',
      'لو هتبدّل حياتك مع حد من اللي في الروم يوم واحد، هتختار مين؟'
    ],
    dare: [
      'غني مقطع من أغنية شعبية بصوت عالي في المايك لمدة 15 ثانية!',
      'كلّم أول شخص في قائمة المكالمات عندك وقوله "أنا جعان أوي" واقفل.',
      'اقرأ آخر رسالة واتساب وصلتلك بصوت درامي كأنك في فيلم!',
      'اتكلم باللغة العربية الفصحى بس لمدة دقيقتين كاملين.',
      'قول 3 مميزات و3 عيوب في نفسك من غير ما تضحك.',
      'قلّد صوت شخصية كرتونية أو مذيع مشهور لمدة 20 ثانية.'
    ],
    // قاموس احتياطي للحروف الصعبة (زي الذال، الظاء، الضاد، الغين)
    busOffline: {
      ذ: {
        ولد: ['ذكي', 'ذياب', 'ذكوان'],
        بنت: ['ذكرى', 'ذهبية', 'ذكية'],
        حيوان: ['ذئب', 'ذبابة'],
        نبات: ['ذرة'],
        جماد: ['ذهب', 'ذراع'],
        بلاد: ['ذمار'],
        اكلة: ['ذرة مشوية', 'ذرة']
      },
      ظ: {
        ولد: ['ظافر', 'ظريف'],
        بنت: ['ظريفة', 'ظلال'],
        حيوان: ['ظبي'],
        نبات: ['ظيان'],
        جماد: ['ظرف', 'ظفر'],
        بلاد: ['ظفار'],
        اكلة: ['ظفرة']
      },
      ض: {
        ولد: ['ضياء', 'ضاحي'],
        بنت: ['ضحى', 'ضياء'],
        حيوان: ['ضفدع', 'ضبع'],
        نبات: ['ضريع'],
        جماد: ['ضوء', 'ضرس'],
        بلاد: ['ضبا'],
        اكلة: ['ضاني']
      }
    }
  };

  window.AIGamesEngine = {
    setApiKey(key) {
      localStorage.setItem('eld5la2_gemini_key', (key || '').trim());
    },

    /**
     * حكم ذكي للعبة أوتوبيس كومبليت
     * @param {string} letter - الحرف المطلوب (مثال: "ذ")
     * @param {Object} answers - مثال: { ولد: "ذكي", بنت: "ذئب", حيوان: "ذئب", نبات: "ذرة" }
     * @returns {Promise<{total: number, details: Object}>}
     */
    async judgeBusComplete(letter, answers) {
      const target = normalizeArabic(letter)[0] || '';
      try {
        const prompt = `أنت حكم صارم ودقيق للعبة "أوتوبيس كومبليت" باللهجة المصرية.
الحرف المطلوب: "${letter}"
إجابات اللاعب: ${JSON.stringify(answers)}

القواعد:
1. الكلمة لازم تبدأ فعلاً بحرف "${letter}" (بعد إزالة ال التعريف لو موجودة).
2. الأهم: الكلمة لازم تكون **صحيحة فعلاً في الخانة بتاعتها** (مثلاً لو كتب "ذئب" في خانة "ولد" تتحسب false و 0 درجة، ولو كتب "ذرة" في خانة "جماد" تتحسب false).
3. الدرجة: 10 للإجابة الصحيحة، 0 للخطأ أو الفاضي.

رد بـ JSON فقط بهذا الشكل:
{
  "details": {
    "اسم_الخانة": { "valid": true, "score": 10, "reason": "سبب قصير جداً" }
  },
  "total": 0
}`;
        const result = await callGemini(prompt);
        if (result && result.details) return result;
      } catch (e) {
        // Fallback ذكي بدون نت أو مفتاح
      }

      const details = {};
      let total = 0;
      const dict = FALLBACK_DATA.busOffline[letter] || {};
      for (const [category, rawVal] of Object.entries(answers || {})) {
        const val = (rawVal || '').toString().trim();
        const normVal = normalizeArabic(val);
        if (!val || normVal[0] !== target) {
          details[category] = { valid: false, score: 0, reason: 'لا تبدأ بالحرف المطلوب' };
          continue;
        }
        const catList = dict[category];
        if (catList) {
          const isMatch = catList.some((w) => normalizeArabic(w) === normVal);
          details[category] = {
            valid: isMatch,
            score: isMatch ? 10 : 0,
            reason: isMatch ? 'إجابة صحيحة' : `ليست ${category} صحيحة`
          };
        } else {
          details[category] = { valid: val.length >= 2, score: val.length >= 2 ? 10 : 0, reason: 'مقبولة مؤقتاً' };
        }
        total += details[category].score;
      }
      return { total, details };
    },

    /**
     * توليد سؤال أو تحدي جديد باللهجة المصرية بدون تكرار
     * @param {'truth'|'dare'|'trivia'|'audience'} type
     * @param {string[]} usedList - الأسئلة السابقة لمنع التكرار
     */
    async generateQuestion(type = 'truth', usedList = []) {
      const avoid = usedList.slice(-15).join(' | ');
      try {
        const labels = {
          truth: 'سؤال صراحة جريء وممتع باللهجة المصرية',
          dare: 'تحدي كوميدي وممتع يناسب روم صوتي أو أصدقاء باللهجة المصرية',
          trivia: 'سؤال معلومات عامة شيّق مع 4 اختيارات وإجابة صحيحة',
          audience: 'سؤال على طريقة "إجابة الجمهور" (حاجة معظم المصريين بيتفقوا عليها) مع أشهر إجابة'
        };
        const prompt = `ولّد عنصر واحد جديد للعبة جماعية: ${labels[type] || labels.truth}.
تجنب تكرار: ${avoid || 'لا يوجد'}.
رد بـ JSON فقط بهذا الشكل:
{ "text": "النص هنا", "options": [], "answer": "" }`;
        const result = await callGemini(prompt);
        if (result && result.text) return result;
      } catch (e) {
        // Fallback محلي
      }
      const bank = FALLBACK_DATA[type === 'dare' ? 'dare' : 'truth'];
      const filtered = bank.filter((q) => !usedList.includes(q));
      const pool = filtered.length ? filtered : bank;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      return { text: picked, options: [], answer: '' };
    }
  };
})();
