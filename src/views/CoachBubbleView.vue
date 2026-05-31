<!-- CoachBubbleView -->
<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { listen, emit } from '@tauri-apps/api/event';

const promptState = ref<any>(null);
const selectedValue = ref<string>('');

onMounted(async () => {
 
  await listen('coach-sync-state', (event: any) => {
    promptState.value = event.payload;
    
    if (promptState.value?.dropdownOptions?.length > 0) {
       selectedValue.value = promptState.value.dropdownOptions[0].value;
    }
  });
});

async function handleAction(actionName: string) {
  await emit('coach-response', { action: actionName, payload: selectedValue.value });
}
</script>

<template>
  <!-- Only render if we have a state -->
  <div v-if="promptState" class="overlay-root">
      
      <!-- MODE 1: THE COACH BUBBLE -->
      <div v-if="promptState.mode === 'coach'" class="bubble-layout">
        <div class="dialog-box">
          <div class="message-content">{{ promptState.message }}</div>
          <div v-if="promptState.timeString" class="bubble-timer">{{ promptState.timeString }}</div>
          <div class="button-row">
            <button v-for="btn in promptState.buttons" :key="btn.action" :class="['action-btn', btn.className]" @click="handleAction(btn.action)">
              {{ btn.label }}
            </button>
          </div>
        </div>
        <div class="coach-container" data-tauri-drag-region>
           <img :src="`/src/assets/${promptState.emote}.png`" alt="Coach" class="coach-img" />
        </div>
      </div>

      <!-- --- WHAT CHANGED: NEW MODE 2: THE ALIBI PROMPT --- -->
      <!-- A serious, centered modal for accountability checks -->
      <div v-if="promptState.mode === 'alibi'" class="alibi-layout" data-tauri-drag-region>
          <div class="alibi-card">
              <span class="material-icons warning-icon">security</span>
              <h2>{{ promptState.message }}</h2>
             
              
              <div v-if="promptState.timeString" class="alibi-time">
                  {{ promptState.timeString }}
              </div>

              
              <div class="log-as-text">Log Suspended Time As : </div>
              <div class="alibi-buttons">
                <button v-for="btn in promptState.buttons" :key="btn.action" :class="['alibi-btn', btn.className]" @click="handleAction(btn.action)">
                  {{ btn.label }}
                </button>
              </div>
              <!-- NEW: Dynamic Select List for Task Assignment -->
              <div v-if="promptState.dropdownOptions?.length > 0" class="alibi-dropdown">
                  <select v-model="selectedValue" class="task-select">
                      <option v-for="opt in promptState.dropdownOptions" :key="opt.value" :value="opt.value">
                          {{ opt.label }}
                      </option>
                  </select>
              </div>
          </div>
      </div>

      <!-- MODE 3 - HUD MINIMAL TICKER --- -->
      <div v-if="promptState.mode === 'hud'" class="hud-layout" data-tauri-drag-region>
          <div class="hud-timer-only">
              {{ promptState.timeString }}
          </div>
      </div>

  </div>
</template>

<style scoped>
html { background-color: transparent; }

.bubble-layout {
  --tauri-drag-region: true;
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  height: 100%;
  width: 100%;
  padding: 0 20px 20px 20px;
  overflow: visible;
  background-color: transparent;
  font-variant: small-caps;
}

.dialog-box {
  background: hsla(227, 26%, 26%, 0.7);
  border: 3px solid hsl(227, 26%, 36%); 
  color: var(--text-primary);
  border-radius: 55px;
  padding: 20px 160px 20px 40px;
  width: 100%;
  min-height: 100px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.3);
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.message-content {
  font-family: 'Arial Black', Gadget, sans-serif;
  font-weight: 900;
  font-size: 1.5rem;
  margin-bottom: 15px;
}

.button-row {
  display: flex;
  flex-wrap: wrap; /* --- WHAT CHANGED: Allow stacking --- */
  justify-content: flex-start; /* Or center if you prefer */
  gap: 8px; /* Slightly tighter */
  max-width: 85%; /* Ensures it doesn't touch the coach on the right */
}

.action-btn {
  border: none;
  border-radius: 8px;
  padding: 6px 16px;
  font-weight: bold;
   font-size: 0.9rem; 
  cursor: pointer;
  box-shadow: 0 2px 4px rgba(0,0,0,0.2);
  transition: transform 0.1s;
  font-variant: small-caps;
  font-family: Arial, Helvetica, sans-serif;
}
.action-btn:hover { transform: translateY(-1px); }

/* Aesthetic Mapping for the Coach Window */
.action-btn.btn-primary { background-color: #b5d8b6; color: #333; }
.action-btn.btn-tiertiary { background-color: #979797; color: white; }
.action-btn.btn-danger { background-color: #f26c6c; color: white; }
.action-btn.btn-secondary { background-color: transparent; border: 2px solid #a5adce; color: #cad3f5; }

.coach-container {
  position: absolute;
  right: 20px;
  bottom: -10px;
  width: 170px;
  height: auto;
  pointer-events: none;
}

.coach-container img {
  width: 100%;
  display: block;
  transform: translate(-20px, -30px); 
}

.bubble-timer {
  font-family: monospace;
  font-size: 3.5rem;
  font-weight: 900;
  color: #9ece6a;
  margin-bottom: 15px;
  line-height: 1;
}



.alibi-layout {
    width: 100%; height: 100%;
    display: flex; justify-content: center; align-items: center;
}

.alibi-card {
    background: hsla(220, 30%, 20%, 0.6);
    border: 2px solid #31303e; /* Red warning border */
    border-radius: 16px;
    padding: 40px;
    text-align: center;
  
    width: 100%; max-width: 600px;
}

.log-as-text{

  font-size: 1.5rem;
  font-family: monospace;
  font-weight: bold;
  color: var(--text-primary);
  margin-bottom: 10px;
}

.warning-icon { font-size: 64px; color: #f7768e; margin-bottom: 20px; }
.alibi-card h2 { color: var(--text-primary); font-size: 2rem; margin-bottom: 10px; }
.alibi-subtext { color: var(--text-secondary); margin-bottom: 30px; }

.alibi-time {
    font-family: monospace; font-size: 2rem; 
    font-weight: bold;
    color: #f2cb6c; 
    margin-bottom: 10px;
}

.alibi-buttons {
    display: flex; gap: 15px;
  
}

.alibi-btn {
    padding: 6px 12px; 
    border-radius: 12px; font-weight: bold; font-size: 1.1rem;
    cursor: pointer; border: none; transition: transform 0.1s;
      flex : 1;
}
.alibi-btn:hover { transform: translateY(-2px); }
.alibi-btn.btn-danger { 
  background: rgba(247, 118, 142, 0.5); 
  color: #f3c3cc; border: 1px solid #f7768e; 
}
.alibi-btn.btn-primary { 
  background: rgba(158, 206, 106, 0.6); 
  color: #cacaca; 
  border: 1px solid #9ece6a; 
}
.alibi-btn.btn-secondary { 
  background: rgba(56, 56, 56, 0.4); 
  color: var(--text-primary); 
  border: 1px solid  rgba(167, 167, 167, 0.4); 
}


.overlay-root {
  width: 100%;
  height: 100%;
  overflow: visible;
  display: flex;
  align-items: flex-end; /* Keeps the bubble at the bottom of the window */
  padding-bottom: 20px; /* Slight gap from the monitor edge */
}



.hud-layout {
    width: 100%; height: 100%;
    display: flex; justify-content: center; align-items: flex-start; /* Align top */
}
.hud-card {
    background: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 16px;
    padding: 10px 20px;
    display: flex;
    align-items: center;
    gap: 15px;
    box-shadow: 0 4px 15px rgba(0,0,0,0.3);
}
.hud-message { color: var(--text-secondary); font-size: 0.9rem; font-variant: small-caps; }
.hud-timer { font-family: monospace; font-size: 1.5rem; font-weight: bold; color: #f2cb6c; }
.hud-timer-only {
    font-family: monospace; font-size: 1.8rem; font-weight: bold; color: #f2cb6c;
    background: rgba(0, 0, 0, 0.8);
    padding: 4px 12px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.1);
}
/* --- ALIBI SELECT STYLES --- */
.alibi-dropdown { 
  margin-top: 15px; 
}
.task-select {
    width: 100%; padding: 12px;
    background: rgba(0, 0, 0, 0.5);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    border-radius: 8px; font-size: 1rem;
}
.task-select:focus { outline: none; border-color: var(--accent-primary); }
</style>