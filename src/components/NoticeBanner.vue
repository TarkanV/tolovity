<script setup lang="ts">
import { useNoticeStore } from '../stores/noticeStore';
const noticeStore = useNoticeStore();
</script>

<template>
  <!-- Only occupies space if visible -->
  <div class="notice-area">
  <div v-if="noticeStore.isVisible" class="notice-wrapper">
    <div class="notice-content">
      <span class="message-text">{{ noticeStore.message }}</span>
      
      <div class="button-group">
        <button 
          v-for="btn in noticeStore.buttons" 
          :key="btn.label"
          class="notice-btn"
          :style="{ color: btn.color }"
          @click="btn.action"
        >
          {{ btn.label }}
        </button>
        
        <!-- Standard dismiss button -->
        <button class="dismiss-btn" @click="noticeStore.dismiss">
          <span class="material-icons">close</span>
        </button>
      </div>
    </div>
  </div>
  </div>
</template>

<style scoped>
.notice-area {
  width: 100%;
  min-height: 50px;      
  
}

.notice-wrapper {
  width: 100%;
  margin-bottom: 10px; /* Space between banner and the title below it */
  border-radius: 8px;
  background-color: rgba(137, 180, 250, 0.15); /* Subtle version of accent color */
  border-left: 
  4px solid var(--accent-primary);
  min-height: 40px;
}

.notice-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  min-height: 40px; /* Forces a "one line" look */
}

.message-text {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-primary);
}

.button-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.notice-btn {
  background: transparent;
  border: none;
  font-weight: bold;
  font-size: 0.85rem;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 4px;
}

.notice-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.dismiss-btn {
  background: transparent;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  opacity: 0.6;
}

.dismiss-btn:hover { opacity: 1; }

.dismiss-btn .material-icons { font-size: 18px; }
</style>