// NEW FILE: src/utils/audioManager.ts

// Automatically find all audio files in the folder and get their URLs
const audioModules = import.meta.glob('/src/assets/audio/*.{mp3,wav,ogg}', { eager: true, query: '?url' });

// Export this list so the Settings Store can use it for dropdowns!
export const availableSounds = [{ label: 'None', value: '' }];
const soundMap: Record<string, string> = {};

for (const path in audioModules) {
    const filename = path.split('/').pop()?.replace(/\.[^/.]+$/, "") || '';
    const url = (audioModules[path] as any).default || audioModules[path];
    
    soundMap[filename] = url;
    availableSounds.push({ label: filename, value: filename });
}

export function playSound(name: string) {
    if (!name || !soundMap[name]) return;
    const audio = new Audio(soundMap[name]);
    audio.play().catch(e => console.warn('Audio play failed:', e));
}