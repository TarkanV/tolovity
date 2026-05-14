<script setup lang="ts">
    import { useUiStore } from '../stores/uiStore';
    const ui = useUiStore();

</script>

<template>
    <div v-if="ui.isOpen" class="dialog-overlay" @click.self="ui.handleAction(false)">
        <div class="dialog-card">
           <h3 :class="{ 'text-danger': ui.isDanger }">{{ ui.title }}</h3>
           <p>{{ ui.message }}</p>
           <div class="dialog-actions">
                <button class="btn-secondary" @click="ui.handleAction(false)">{{ ui.cancelText }}</button>
                <button :class="ui.isDanger ? 'btn-danger' : 'btn-primary'" @click="ui.handleAction(true)">
                {{ ui.confirmText }}
                </button>
            </div>
        </div>
    </div>
</template>
<style scoped>
.dialog-overlay {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background: rgba(0, 0, 0, 0.75);
  display: flex; justify-content: center; align-items: center;
  z-index: 9999;
}
.dialog-card {
  background: var(--bg-secondary);
  padding: 24px; border-radius: 12px;
  width: 400px; max-width: 90vw;
  border: 1px solid var(--border-color);
  box-shadow: 0 10px 25px rgba(0,0,0,0.5);
}
h3 { margin-bottom: 12px; font-size: 1.25rem; }
p { color: var(--text-secondary); margin-bottom: 24px; line-height: 1.5; }
.text-danger { color: #f7768e; }
.dialog-actions { display: flex; justify-content: flex-end; gap: 12px; }

button { padding: 10px 20px; border-radius: 8px; cursor: pointer; font-weight: 600; border: none; }
.btn-secondary { background: transparent; color: var(--text-primary); }
.btn-secondary:hover { background: rgba(255,255,255,0.05); }
.btn-primary { background: var(--accent-primary); color: #000; }
.btn-danger { background: #f7768e; color: #000; }
</style>