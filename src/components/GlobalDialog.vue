<script setup lang="ts">
    import { useUiStore } from '../stores/uiStore';
    import { onMounted, onUnmounted } from 'vue';
    const ui = useUiStore();

    function handleKeydown(e: KeyboardEvent) {

        
        if (!ui.isOpen) return;
     
        if (e.key === 'Enter') {
            const defaultBtn = ui.buttons.find(b => b.isDefault);
            if (defaultBtn) ui.handleAction(defaultBtn.value);
        } else if (e.key === 'Escape') {
            const cancelBtn = ui.buttons.find(b => b.isCancel);
            if (cancelBtn) ui.handleAction(cancelBtn.value);
        }
    }

    onMounted(() => window.addEventListener('keydown', handleKeydown));
    onUnmounted(() => window.removeEventListener('keydown', handleKeydown));

</script>

<!-- IN src/components/GlobalDialog.vue -->

<template>
    <div v-if="ui.isOpen" class="dialog-overlay" @click.self="ui.handleAction(false)">
        <div class="dialog-card">
           <!-- Keep your existing header logic -->
           <h3 :class="{ 'text-danger': ui.isDanger }">{{ ui.title }}</h3>
           <p>{{ ui.message }}</p>
           
           <div class="dialog-actions">
                <!-- NEW: Dynamic loop that respects your CSS classes -->
                <button 
                    v-for="btn in ui.buttons" 
                    :key="btn.label"
                    :class="btn.className || 'btn-primary'"
                    @click="ui.handleAction(btn.value)"
                >
                    {{ btn.label }}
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