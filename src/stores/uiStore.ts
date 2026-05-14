import { defineStore } from "pinia";

import { ref } from "vue";

export const useUiStore = defineStore('uiStore', () => {
    const isOpen = ref(false);
    const title = ref('');
    const message = ref('');
    const confirmText = ref('Confirm');
    const cancelText = ref('Cancel');
    const isDanger = ref(false);

    let resolvePromise: (value: boolean) => void;


    function confirm(options: { title: string; message: string; confirmText?: string; cancelText?: string; isDanger?: boolean }) {
        title.value = options.title;
        message.value = options.message;
        confirmText.value = options.confirmText || 'Confirm';
        cancelText.value = options.cancelText || 'Cancel';
        isDanger.value = options.isDanger || false;
        isOpen.value = true;

        // Return a promise that the UI will resolve later
        return new Promise<boolean>((res) => {
            resolvePromise = res;
        });
    }

    function handleAction(result: boolean) {
        isOpen.value = false;
        if (resolvePromise) resolvePromise(result);
    }

    return { isOpen, title, message, confirmText, cancelText, isDanger, confirm, handleAction };


}) 