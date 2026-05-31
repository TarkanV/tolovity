import { defineStore, acceptHMRUpdate } from 'pinia';
import { ref } from 'vue';

export interface NoticeButton {
  label: string;
  action: () => void;
  color?: string; // e.g. "var(--accent-primary)"
}

export const useNoticeStore = defineStore('notice', () => {
  const isVisible = ref(false);
  const message = ref('');
  const buttons = ref<NoticeButton[]>([]);

  /**
   * Pushes a new notice to the banner area.
   */
  function showNotice(msg: string, actionButtons: NoticeButton[] = []) {
    message.value = msg;
    buttons.value = actionButtons;
    isVisible.value = true;
  }

  function dismiss() {
    isVisible.value = false;
    message.value = '';
    buttons.value = [];
  }

  return { isVisible, message, buttons, showNotice, dismiss };
});


