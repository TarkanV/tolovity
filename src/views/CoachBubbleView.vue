<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { listen, emit } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';

const message = ref("");
const buttons = ref<{label: string, action: string, color: string}[]>([]);

const currentEmote = ref('coach_neutral'); // Default image filename

// Add the timer ref
const timerString = ref("");

onMounted(async () => {
  await listen('coach-open', (event: any) => {
    message.value = event.payload.message;
    buttons.value = event.payload.buttons || [];
    currentEmote.value = event.payload.emote || 'coach_neutral';
    console.log("emote");
    console.log(currentEmote.value);
    timerString.value = ""; // Reset timer string when morphing
  });

  // NEW: Listen for the ticker
  await listen('coach-tick', (event: any) => {
    timerString.value = event.payload.timeString;
  });
});

async function handleAction(actionName: string) {
  await emit('coach-response', { action: actionName });
  // REMOVED: await getCurrentWindow().hide();
  // We let the coachStore handle banishing so it can morph smoothly!
};



</script>

<template>
  <div class="bubble-layout">
    <div class="dialog-box">
      <div class="message-content">{{ message }}</div>

        <div v-if="timerString" class="bubble-timer">{{ timerString }}</div>
      
        <div class="button-row">
        <!-- Loop through the buttons sent from the main window -->
        <button 
          v-for="btn in buttons" 
          :key="btn.action"
          class="action-btn"
          :style="{ backgroundColor: btn.color }"
          @click="handleAction(btn.action)"
        >
          {{ btn.label }}
        </button>
      </div>
    </div>

    <!-- Coach's Container -->
    <div class="coach-container" data-tauri-drag-region>
       <img :src="`/src/assets/${currentEmote}.png`" alt="Coach" class="coach-img" />
    </div>
  </div>
</template>

<style scoped>
/* Ensure the root element can be dragged */
html{
  background-color: transparent;  
}

.bubble-layout {
  --tauri-drag-region: true;
  position: relative;
  display: flex;
  align-items: flex-end; /* Aligns content to the bottom */
  justify-content: center;
  height: 100%;
  padding: 0 20px 20px 20px;
  overflow: visible; /* Allows Coach to overflow the border */
  background-color: transparent;

    font-variant: small-caps;
}

.dialog-box {
  background: hsl(227, 26%, 26%); /* Light gray to match image */
  border: 3px solid hsl(227, 26%, 36%); 
  color: var(--text-primary);
  border-radius: 55px; /* Pill shape */
  padding: 20px 160px 20px 40px; /* Right padding to make space for Coach */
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
  gap: 15px;
}

.action-btn {
  border: none;
  border-radius: 8px;
  padding: 8px 24px;
  font-weight: bold;
  font-size: 1rem;
  color: rgb(86, 86, 86);
  cursor: pointer;
  box-shadow: 0 2px 4px rgba(0,0,0,0.2);
  transition: transform 0.1s;
   font-variant: small-caps;
   font-family: Arial, Helvetica, sans-serif;
}
.action-btn:hover {
  transform: translateY(-1px);
}
/* Specific colors based on the image */
.action-btn[style*="#b5d8b6"] { color: #333; }
.action-btn[style*="#f26c6c"] { color: white; }

.coach-container {
  position: absolute;
  right: 20px;
  bottom: -10px; /* Start from slightly below the bottom edge */
  width: 170px; /* Adjust size as needed */
  height: auto;
  pointer-events: none; /* Make sure Coach doesn't block clicks on the window behind */
}

.coach-container img {
  width: 100%;
  display: block;
  /* This creates the "overflowing" effect upwards */
  transform: translate(-20px, -30px); 
}

.bubble-timer {
  font-family: monospace;
  font-size: 3.5rem;
  font-weight: 900;
  color: #9ece6a; /* Restful green */
  margin-bottom: 15px;
  line-height: 1;
}


</style>