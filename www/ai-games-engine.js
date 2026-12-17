(function (window) {
  const FIREBASE_KEY_URL = 'https://el-d5la2-default-rtdb.firebaseio.com/app_config/gemini_api_key.json';
  const STORAGE_KEY = 'eld5la2_gemini_api_key';
  const MODEL_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

  let cachedApiKey = localStorage.getItem(STORAGE_KEY) || '';
  let keyLoadPromise = null;

  async function loadApiKeyFromFirebase() {
    if (cachedApiKey) return cachedApiKey;
    if (keyLoadPromise) return keyLoadPromise;

    keyLoadPromise = (async () => {
      try {
        const res = await fetch(FIREBASE_KEY_URL);
        if (!res.ok) return '';
        const key = await res.json();
        if (typeof key === 'string' && key.trim().length > 10) {
          cachedApiKey = key.trim();
          localStorage.setItem(STORAGE_KEY, cachedApiKey);
          return cachedApiKey;
        }
      } catch (e) {
        console.warn('AIGamesEngine: Could not fetch key from Firebase', e);
      }
      return '';
    })();

    return keyLoadPromise;
  }

  async function callGemini(prompt) {
    const apiKey = await loadApiKeyFromFirebase();
    if (!apiKey) return null;

    try {
      const res = await fetch(`${MODEL_URL}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7 }
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
    } catch (e) {
      console.warn('AIGamesEngine: Gemini request failed', e);
      return null;
    }
  }

  const FALLBACK_QUESTIONS = {
    truth: [
      'إيه أكتر موقف محرج حصلك قدام ناس كتير؟',
      'لو معاك مليون جنيه دلوقتي هتصرفهم في إيه أول حاجة؟',
      'إيه السر اللي مخبيه عن صحابك؟'
    ],
    dare: [
      'اعمل صوت ديك لمدة 10 ثواني!',
      'قول جملة صعبة بسرعة 5 مرات من غير ما تتلغبط!',
      'ابعت إيموجي قلب لآخر شخص كلمته على الواتساب.'
    ],
    trivia: [
      { q: 'ما هي عاصمة مصر؟', options: ['الإسكندرية', 'القاهرة', 'الجيزة', 'أسوان'], answer: 'القاهرة' },
      { q: 'كم عدد لاعبي فريق كرة القدم في الملعب؟', options: ['9', '10', '11', '12'], answer: '11' },
      { q: 'ما هو أسرع حيوان بري؟', options: ['الأسد', 'الفهد', 'النمر', 'الحصان'], answer: 'الفهد' }
    ]
  };

  const AIGamesEngine = {
    setApiKey(key) {
      cachedApiKey = (key || '').trim();
      if (cachedApiKey) {
        localStorage.setItem(STORAGE_KEY, cachedApiKey);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    },

    getApiKey: loadApiKeyFromFirebase,

    async judgeBusComplete(letter, answers) {
      const prompt = `أنت حكم لعبة "أوتوبيس كومبليت" باللغة العربية.
الحرف المطلوب: "${letter}"
إجابات اللاعب: ${JSON.stringify(answers)}

تحقق من كل فئة هل الإجابة صحيحة وتبدأ بالحرف المطلوب (مع مراعاة الهمزات مثل أ/إ/آ/ا والتاء المربوطة/الهاء).
أرجع JSON فقط بهذا الشكل بدون أي نص إضافي:
{
  "results": { "اسم_الفئة": { "valid": true, "score": 10, "reason": "سبب قصير" } },
  "totalScore": 0
}`;

      const raw = await callGemini(prompt);
      if (raw) {
        try {
          const clean = raw.replace(/```json|```/g, '').trim();
          return JSON.parse(clean);
        } catch (e) {}
      }

      // Fallback local check
      const results = {};
      let totalScore = 0;
      const target = (letter || '').trim()[0] || '';
      for (const [cat, val] of Object.entries(answers || {})) {
        const word = String(val || '').trim();
        const valid = word.length >= 2 && (!target || word.startsWith(target));
        const score = valid ? 10 : 0;
        totalScore += score;
        results[cat] = { valid, score, reason: valid ? 'إجابة مقبولة' : 'لا تبدأ بالحرف المطلوب أو قصيرة' };
      }
      return { results, totalScore };
    },

    async generateQuestion(type = 'trivia', topic = 'معلومات عامة') {
      if (type === 'truth' || type === 'dare') {
        const label = type === 'truth' ? 'صراحة' : 'تحدي';
        const prompt = `اعطني سؤال "${label}" واحد ممتع ومناسب للشباب باللهجة المصرية، في سطر واحد فقط بدون مقدمات.`;
        const text = await callGemini(prompt);
        if (text) return text.trim();
        const list = FALLBACK_QUESTIONS[type];
        return list[Math.floor(Math.random() * list.length)];
      }

      const prompt = `اعطني سؤال اختيار من متعدد واحد عن "${topic}" باللغة العربية.
أرجع JSON فقط بهذا الشكل:
{"q": "السؤال", "options": ["خيار1", "خيار2", "خيار3", "خيار4"], "answer": "الإجابة الصحيحة"}`;

      const raw = await callGemini(prompt);
      if (raw) {
        try {
          const clean = raw.replace(/```json|```/g, '').trim();
          return JSON.parse(clean);
        } catch (e) {}
      }
      const list = FALLBACK_QUESTIONS.trivia;
      return list[Math.floor(Math.random() * list.length)];
    }
  };

  window.AIGamesEngine = AIGamesEngine;
  loadApiKeyFromFirebase();
})(window);
