/**
 * EL D5LA2 - AI Games Engine (Fixed & Upgraded)
 * يدعم: أوتوبيس كومبليت، صراحة أو تحدي، حرب المعرفة / إجابة الجمهور
 */
(function () {
  const DEFAULT_MODEL = 'gemini-2.5-flash';
  const FALLBACK_MODEL = 'gemini-2.0-flash';
  const KEY_STORAGE = 'eld5la2_gemini_key';

  let cachedKey = localStorage.getItem(KEY_STORAGE) || '';

  // جلب مفتاح Gemini من Firebase Realtime Database
  async function getApiKey(forceRefresh = false) {
    if (cachedKey && !forceRefresh) return cachedKey;

    try {
      if (window.firebase && firebase.database) {
        const snap = await firebase.database().ref('config/gemini_api_key').once('value');
        const val = snap.val();
        if (val && typeof val === 'string' && val.trim().length > 10) {
          cachedKey = val.trim();
          localStorage.setItem(KEY_STORAGE, cachedKey);
          return cachedKey;
        }
      }
    } catch (e) {
      console.warn('[AI Engine] Failed to fetch API key from Firebase:', e);
    }

    return cachedKey || '';
  }

  // تنظيف رد Gemini من أي markdown واستخراج JSON سليم
  function parseCleanJSON(text) {
    if (!text) return null;
    try {
      return JSON.parse(text.trim());
    } catch (_) {
      const cleaned = text
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      }
      const firstBracket = cleaned.indexOf('[');
      const lastBracket = cleaned.lastIndexOf(']');
      if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
        return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
      }
      throw new Error('Invalid JSON in AI response');
    }
  }

  // استدعاء Gemini API مع دعم الموديل الاحتياطي
  async function callGemini(prompt, temperature = 0.7) {
    const apiKey = await getApiKey();
    if (!apiKey) {
      throw new Error('NO_API_KEY');
    }

    const models = [DEFAULT_MODEL, FALLBACK_MODEL];
    let lastError = null;

    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              responseMimeType: 'application/json'
            }
          })
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!rawText) throw new Error('Empty AI response');

        return parseCleanJSON(rawText);
      } catch (err) {
        lastError = err;
        console.warn(`[AI Engine] Model ${model} failed:`, err.message);
      }
    }

    throw lastError || new Error('AI_CALL_FAILED');
  }

  // إجابات احتياطية (Fallback) لو الإنترنت أو المفتاح مش شغال
  const FALLBACK_QUESTIONS = {
    truth: [
      'إيه أكتر موقف محرج حصلك قدام الناس؟',
      'مين أكتر شخص بتثق فيه وبتحكيله أسرارك؟',
      'إيه الصفة اللي نفسك تغيرها في نفسك؟',
      'هل كذبت قبل كده عشان تتهرب من خروجة؟',
      'إيه أغرب حلم حلمته ولسه فاكره؟'
    ],
    dare: [
      'ابعت إيموجي عشوائي لأول واحد في الواتساب عندك.',
      'غني جملة من أغنية بتحبها بصوت عالي في المايك.',
      'احكي نكتة وحاول متضحكش لمدة 10 ثواني.',
      'اوصف اللاعب اللي قبلك في كلمتين حلوين.',
      'غيّر اسمك مؤقتاً في الروم لمدة دقيقتين لاسم مضحك.'
    ],
    trivia: [
      {
        q: 'ما هي عاصمة مصر؟',
        options: ['الإسكندرية', 'القاهرة', 'أسوان', 'المنصورة'],
        answerIndex: 1
      },
      {
        q: 'كم عدد لاعبي فريق كرة القدم في الملعب؟',
        options: ['9', '10', '11', '12'],
        answerIndex: 2
      },
      {
        q: 'ما هو أسرع حيوان بري في العالم؟',
        options: ['الأسد', 'الفهد (الشيتا)', 'الحصان', 'النمر'],
        answerIndex: 1
      },
      {
        q: 'في أي قارة تقع دولة البرازيل؟',
        options: ['أفريقيا', 'أوروبا', 'أمريكا الجنوبية', 'آسيا'],
        answerIndex: 2
      }
    ]
  };

  window.AIGamesEngine = {
    setApiKey(key) {
      if (key && typeof key === 'string') {
        cachedKey = key.trim();
        localStorage.setItem(KEY_STORAGE, cachedKey);
      }
    },

    async init() {
      return await getApiKey(true);
    },

    /**
     * تحكيم لعبة أوتوبيس كومبليت بالذكاء الاصطناعي
     * @param {string} letter - الحرف المطلوب
     * @param {Object} answers - { ولد: "...", بنت: "...", حيوان: "...", نبات: "...", جماد: "...", بلاد: "..." }
     */
    async judgeBusComplete(letter, answers) {
      const safeLetter = (letter || '').trim();
      const entries = answers || {};

      const prompt = `أنت حكم مصري عادل وذكي في لعبة "أوتوبيس كومبليت".
الحرف المطلوب: "${safeLetter}".
إجابات اللاعب: ${JSON.stringify(entries)}.

القواعد:
1. تجاهل الهمزات والتفاصيل الصغيرة في بداية الكلمة (مثال: أ = ا = إ = آ، و"ال" التعريف لا تُحتسب في التحقق من الحرف إذا كان الاسم صحيحاً).
2. إذا كانت الخانة فارغة أو غير منطقية أو لا تبدأ بالحرف المطلوب: valid = false, score = 0.
3. إذا كانت الإجابة صحيحة ومعروفة: valid = true, score = 10.
4. اكتب سبباً مختصراً جداً بالعربية المصرية.

أرجع JSON فقط بهذا الشكل بدون أي كلام إضافي:
{
  "results": {
    "اسم الفئة": { "valid": true, "score": 10, "reason": "إجابة صحيحة" }
  },
  "total": 0
}`;

      try {
        const res = await callGemini(prompt, 0.2);
        if (res && res.results) {
          let total = 0;
          Object.values(res.results).forEach(r => {
            total += Number(r.score) || 0;
          });
          res.total = total;
          return res;
        }
        throw new Error('Malformed judge response');
      } catch (err) {
        console.warn('[AI Engine] Falling back to local judge:', err.message);
        const results = {};
        let total = 0;
        const norm = (s) => (s || '').trim().replace(/^[أإآ]/, 'ا').replace(/^ال/, '');
        const target = norm(safeLetter).charAt(0);

        for (const [cat, val] of Object.entries(entries)) {
          const cleanVal = (val || '').trim();
          const ok = cleanVal.length >= 2 && norm(cleanVal).charAt(0) === target;
          const score = ok ? 10 : 0;
          total += score;
          results[cat] = {
            valid: ok,
            score,
            reason: ok ? 'إجابة مقبولة (تحكيم تلقائي)' : 'الإجابة غير صحيحة أو لا تبدأ بالحرف'
          };
        }
        return { results, total, fallback: true };
      }
    },

    /**
     * توليد سؤال لألعاب: truth (صراحة), dare (تحدي), trivia (اختيار من متعدد)
     */
    async generateQuestion(type = 'trivia', topic = 'معلومات عامة') {
      try {
        if (type === 'truth' || type === 'dare') {
          const label = type === 'truth' ? 'صراحة' : 'تحدي';
          const prompt = `اكتب سؤال ${label} واحد فقط باللهجة المصرية، ممتع ومناسب للشباب وللعب الجماعي وبدون أي إساءة.
أرجع JSON فقط بهذا الشكل:
{"question": "نص السؤال هنا"}`;
          const res = await callGemini(prompt, 0.9);
          if (res?.question) return { type, question: res.question };
        } else {
          const prompt = `اكتب سؤال اختيار من متعدد واحد فقط باللغة العربية في مجال "${topic}" مع 4 اختيارات وإجابة واحدة صحيحة.
أرجع JSON فقط بهذا الشكل:
{"q": "نص السؤال", "options": ["خيار 1", "خيار 2", "خيار 3", "خيار 4"], "answerIndex": 0}`;
          const res = await callGemini(prompt, 0.8);
          if (res?.q && Array.isArray(res.options) && res.options.length === 4) {
            return { type: 'trivia', ...res };
          }
        }
        throw new Error('Malformed question response');
      } catch (err) {
        console.warn('[AI Engine] Falling back to local questions:', err.message);
        if (type === 'truth' || type === 'dare') {
          const list = FALLBACK_QUESTIONS[type];
          return {
            type,
            question: list[Math.floor(Math.random() * list.length)],
            fallback: true
          };
        }
        const tList = FALLBACK_QUESTIONS.trivia;
        const pick = tList[Math.floor(Math.random() * tList.length)];
        return { type: 'trivia', ...pick, fallback: true };
      }
    }
  };
})();
