"""Generate mole bonus SFX with ElevenLabs; never print or store credentials."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
JOBS = [
    ('sfx_mole_hit_aiko_01', 'text-to-speech/PDoCXqBQFGsvfO0hNkEs', {
        'text': '[surprised] 아이코~!', 'model_id': 'eleven_v3',
        'language_code': 'ko', 'voice_settings': {'stability': 0.5},
    }),
    ('sfx_mole_appear_pyong_01', 'sound-generation', {
        'text': 'One single cute bouncy cartoon spring pop, pronounced pyong or boing in its musical shape, as a friendly little crystal mole pops out of a hole. Immediate rounded plucky attack, fast rising rubbery pitch bend then tiny sparkling magical chime. Bright polished fantasy mobile game for children, soft and playful, dry isolated close sound, no music, no speech, no ambience, short tail. One event only.',
        'duration_seconds': 0.5, 'prompt_influence': 0.75,
        'model_id': 'eleven_text_to_sound_v2', 'loop': False,
    }),
]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file', type=Path)
    args = parser.parse_args()
    key = os.environ.get('ELEVENLABS_API_KEY')
    if not key and args.env_file:
        for line in args.env_file.read_text(encoding='utf-8-sig').splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                name, value = line.split('=', 1)
                if name.strip() == 'ELEVENLABS_API_KEY':
                    key = value.strip().strip('"').strip("'")
    if not key:
        raise SystemExit('ELEVENLABS_API_KEY is required')
    source = ROOT / 'assets/audio/source/mole'
    runtime = ROOT / 'assets/audio/sfx/mole'
    source.mkdir(parents=True, exist_ok=True)
    runtime.mkdir(parents=True, exist_ok=True)
    for name, endpoint, body in JOBS:
        original = source / f'{name}.mp3'
        if not original.exists():
            request = urllib.request.Request(
                f'https://api.elevenlabs.io/v1/{endpoint}?output_format=mp3_44100_128',
                data=json.dumps(body).encode(),
                headers={'xi-api-key': key, 'Content-Type': 'application/json'},
            )
            try:
                with urllib.request.urlopen(request, timeout=180) as response:
                    data = response.read()
                    if 'audio' not in response.headers.get('Content-Type', '') or len(data) < 1000:
                        raise SystemExit('Generation did not return usable audio')
            except urllib.error.HTTPError as error:
                raise SystemExit(f'Audio generation failed: HTTP {error.code}') from None
            original.write_bytes(data)
            (source / f'{name}.json').write_text(json.dumps({
                'provider': 'ElevenLabs', 'endpoint': endpoint, 'request': body,
                'source': original.name, 'review': 'Generated; listening review pending',
            }, ensure_ascii=False, indent=2), encoding='utf-8')
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
            '-i', str(original), '-af',
            'silenceremove=start_periods=1:start_duration=0.015:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_duration=0.04:start_threshold=-45dB,areverse,highpass=f=70,loudnorm=I=-18:TP=-2:LRA=7,afade=t=in:d=0.005',
            '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', str(runtime / f'{name}.wav')], check=True)
        print(f'Generated and processed {name}', flush=True)

if __name__ == '__main__':
    main()
