// backend/services/aiService.js
const Groq = require('groq-sdk');
const { createClient } = require('redis');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Redis client setup
const redisClient = createClient({ 
  url: process.env.REDIS_URL || 'redis://localhost:6379' 
});
redisClient.connect().catch(console.error);

redisClient.on('ready', () => console.log('✅ Redis Connected'));
redisClient.on('error', (err) => console.log('Redis Error:', err));

async function analyzeSymptoms(name, age, symptoms) {
  // Create cache key from symptoms
  const cacheKey = `ai:${symptoms.toLowerCase().trim().slice(0, 80)}:${age}`;

  // Check Redis cache first
  const cached = await redisClient.get(cacheKey);
  if (cached) {
    console.log('✅ Cache HIT — Skipping Groq API call');
    return JSON.parse(cached);
  }

  console.log('❌ Cache MISS — Calling Groq AI...');

  const prompt = `You are a medical triage AI for an Indian hospital.
Patient: ${name}, Age: ${age}
Symptoms: ${symptoms}
Analyze and respond in this EXACT JSON format only, no extra text:
{
  "priority": <1, 2, 3, or 4>,
  "priorityLabel": "<Emergency|Serious|Moderate|Normal>",
  "department": "<Cardiology|Neurology|Orthopedics|General Medicine|Pediatrics|Emergency>",
  "waitTime": "<Immediately|15 min|45 min|60 min>",
  "reason": "<one line reason in simple english>"
}
Priority rules:
1 = Emergency (chest pain, stroke, severe breathing issues, unconscious)
2 = Serious (high fever 104+, severe pain, vomiting blood)
3 = Moderate (moderate fever, fracture, mild pain)
4 = Normal (cold, routine checkup, mild symptoms)`;

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1,
    max_tokens: 200
  });

  const text = response.choices[0].message.content.trim();
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('AI response parse failed');

  const result = JSON.parse(jsonMatch[0]);

  // Save to Redis cache for 1 hour
  await redisClient.setEx(cacheKey, 3600, JSON.stringify(result));
  console.log('💾 Result cached for 1 hour');

  return result;
}

module.exports = { analyzeSymptoms, redisClient };