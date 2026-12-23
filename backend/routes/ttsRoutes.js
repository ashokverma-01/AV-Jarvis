const express = require('express');

const router = express.Router();

// Sarah (soft female voice). Also works on the free ElevenLabs plan, unlike library voices
const DEFAULT_VOICE_ID = 'EXAVITQu4vr4xnSDxMaL';

router.post('/', async (req, res, next) => {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!apiKey) {
      return res.status(400).json({ message: 'ELEVENLABS_API_KEY not configured' });
    }

    const {
      text,
      voiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID,
    } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Text is required' });
    }

    let response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: text.trim(),
          model_id: 'eleven_flash_v2_5',
          optimize_streaming_latency: 4,
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.75,
          },
        }),
      }
    );

    if (!response.ok && voiceId !== DEFAULT_VOICE_ID) {
      response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_VOICE_ID}`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: text.trim(),
            model_id: 'eleven_flash_v2_5',
            optimize_streaming_latency: 4,
            voice_settings: {
              stability: 0.55,
              similarity_boost: 0.75,
            },
          }),
        }
      );
    }

    if (!response.ok) {
      const errText = await response.text();
      console.error('ElevenLabs TTS error:', response.status, errText);
      return res.status(response.status).json({ message: errText });
    }

    const arrayBuffer = await response.arrayBuffer();
    res.set('Content-Type', 'audio/mpeg');
    res.send(Buffer.from(arrayBuffer));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
