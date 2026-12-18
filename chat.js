// Vercel serverless function: POST /api/chat
// Store OPENAI_API_KEY in Vercel Project Settings > Environment Variables.
// Never put the secret key in index.html or commit it to GitHub.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(503).json({ error: 'The AI coach is not configured yet. Add the API key in Vercel environment variables.' });

  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ error: 'Please enter a question.' });
  if (message.length > 500) return res.status(400).json({ error: 'Please keep your question under 500 characters.' });

  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
  const safeHistory = history
    .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
    .map(item => ({ role: item.role, content: item.content.slice(0, 1000) }));

  const instructions = `You are MuscleIQ Coach, a friendly and careful fitness education assistant. Give clear, practical, age-appropriate general exercise guidance in plain language. Focus on safe technique, gradual progression, balanced training, rest, and recovery. Do not diagnose injuries or medical conditions, prescribe treatment, recommend performance-enhancing drugs, dangerous supplements, extreme dieting, dehydration, or excessive exercise. Do not encourage training through pain. If someone reports pain, injury, dizziness, fainting, chest symptoms, or another concerning symptom, tell them to stop the activity and speak with a qualified healthcare professional or trusted adult; for urgent or severe symptoms, seek emergency help. Do not promise specific physical results. Keep answers concise, supportive, and specific to the question. If a question is unrelated to fitness, briefly say you are designed to help with fitness and exercise.`;

  try {
    const upstream = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-6.3-astra',
        instructions,
        input: [...safeHistory, { role: 'user', content: message }],
        max_output_tokens: 500,
        store: false
      })
    });
    const result = await upstream.json();
    if (!upstream.ok) {
      console.error('OpenAI API error:', result?.error?.message || upstream.status);
      return res.status(502).json({ error: 'The AI service could not answer right now. Please try again shortly.' });
    }
    const reply = (result.output || [])
      .filter(item => item.type === 'message')
      .flatMap(item => item.content || [])
      .filter(item => item.type === 'output_text')
      .map(item => item.text || '')
      .join('\n')
      .trim();
    if (!reply) return res.status(502).json({ error: 'The AI service returned no answer. Please try again.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ reply });
  } catch (error) {
    console.error('MuscleIQ chat error:', error);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}
