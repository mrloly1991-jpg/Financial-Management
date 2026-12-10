/**
 * auth-ui.js — UI-only interaction enhancements for Authentication (Stage 2)
 * Preserves all existing IDs, event handlers, DataService calls, and backend contracts.
 */
(function () {
    'use strict';

    const SPINNER_SVG =
        '<svg class="w-4 h-4 fm-spinner shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">' +
        '<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>' +
        '<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>' +
        '</svg>';

    /**
     * Toggle password input visibility between hidden and plain text.
     */
    window.togglePasswordVisibility = function (inputId, btnEl) {
        const input = document.getElementById(inputId);
        if (!input || !btnEl) return;

        const showPassword = input.type === 'password';
        input.type = showPassword ? 'text' : 'password';
        btnEl.setAttribute('aria-pressed', showPassword ? 'true' : 'false');
        btnEl.setAttribute(
            'aria-label',
            showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
        );

        const eyeOpen = btnEl.querySelector('.icon-eye-open');
        const eyeClosed = btnEl.querySelector('.icon-eye-closed');
        if (eyeOpen && eyeClosed) {
            eyeOpen.classList.toggle('hidden', showPassword);
            eyeClosed.classList.toggle('hidden', !showPassword);
        }
    };

    /**
     * Reset all password inputs inside a container back to masked state.
     */
    window.resetPasswordVisibilityIn = function (container) {
        if (!container) return;
        container.querySelectorAll('input[data-password-field="true"]').forEach((input) => {
            input.type = 'password';
        });
        container.querySelectorAll('[data-password-toggle]').forEach((btn) => {
            btn.setAttribute('aria-pressed', 'false');
            btn.setAttribute('aria-label', 'Tampilkan kata sandi');
            const eyeOpen = btn.querySelector('.icon-eye-open');
            const eyeClosed = btn.querySelector('.icon-eye-closed');
            if (eyeOpen && eyeClosed) {
                eyeOpen.classList.remove('hidden');
                eyeClosed.classList.add('hidden');
            }
        });
    };

    /**
     * Set or restore loading state on a submit button to prevent double submission.
     */
    window.setAuthButtonLoading = function (btn, isLoading, loadingLabel) {
        if (!btn) return;
        if (isLoading) {
            if (!btn.dataset.originalHtml) {
                btn.dataset.originalHtml = btn.innerHTML;
            }
            btn.dataset.loading = 'true';
            btn.disabled = true;
            btn.innerHTML =
                '<span class="inline-flex items-center justify-center gap-2">' +
                SPINNER_SVG +
                '<span>' + (loadingLabel || 'Memproses...') + '</span>' +
                '</span>';
        } else {
            btn.disabled = false;
            delete btn.dataset.loading;
            if (btn.dataset.originalHtml) {
                btn.innerHTML = btn.dataset.originalHtml;
            }
        }
    };

    /**
     * Apply visual invalid highlighting on native validation failure and clear on input.
     */
    window.bindAuthValidationUI = function (form) {
        if (!form || form.dataset.validationBound === 'true') return;
        form.dataset.validationBound = 'true';

        form.addEventListener(
            'invalid',
            function (e) {
                if (e.target && e.target.classList) {
                    e.target.classList.add('fm-input-invalid');
                }
            },
            true
        );

        const clearInvalid = function (e) {
            if (e.target && e.target.classList) {
                e.target.classList.remove('fm-input-invalid');
            }
        };

        form.addEventListener('input', clearInvalid);
        form.addEventListener('change', clearInvalid);
    };

    window.clearValidationStateIn = function (container) {
        if (!container) return;
        container.querySelectorAll('.fm-input-invalid').forEach((el) => {
            el.classList.remove('fm-input-invalid');
        });
    };

    /**
     * Enhance #auth-modal on index.html without modifying js/app.js.
     */
    function initDashboardAuthModalUI() {
        const modal = document.getElementById('auth-modal');
        if (!modal) return;

        const loginForm = document.getElementById('modal-form-login');
        const regForm = document.getElementById('modal-form-register');
        bindAuthValidationUI(loginForm);
        bindAuthValidationUI(regForm);

        const origOpen = window.openAuthModal;
        const origClose = window.closeAuthModal;
        const origSwitch = window.switchModalAuthTab;
        const origSubmitLogin = window.submitModalLogin;
        const origSubmitRegister = window.submitModalRegister;

        let closeTimer = null;
        let mouseDownOnBackdrop = false;

        if (typeof origOpen === 'function') {
            window.openAuthModal = function () {
                if (closeTimer) {
                    clearTimeout(closeTimer);
                    closeTimer = null;
                }
                modal.classList.remove('is-closing');
                origOpen();
                requestAnimationFrame(() => {
                    modal.classList.add('is-open');
                });
                const isRegVisible = regForm && !regForm.classList.contains('hidden');
                const focusTarget = isRegVisible
                    ? document.getElementById('modal-reg-nama')
                    : document.getElementById('modal-login-email');
                if (focusTarget) {
                    setTimeout(() => focusTarget.focus(), 60);
                }
            };
        }

        if (typeof origClose === 'function') {
            window.closeAuthModal = function () {
                if (modal.classList.contains('hidden')) return;
                const prefersReduced =
                    window.matchMedia &&
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

                modal.classList.remove('is-open');
                if (prefersReduced) {
                    origClose();
                    resetPasswordVisibilityIn(modal);
                    clearValidationStateIn(modal);
                    return;
                }

                modal.classList.add('is-closing');
                if (closeTimer) clearTimeout(closeTimer);
                closeTimer = setTimeout(() => {
                    origClose();
                    modal.classList.remove('is-closing');
                    resetPasswordVisibilityIn(modal);
                    clearValidationStateIn(modal);
                    closeTimer = null;
                }, 180);
            };
        }

        if (typeof origSwitch === 'function') {
            window.switchModalAuthTab = function (mode) {
                origSwitch(mode);
                resetPasswordVisibilityIn(modal);
                clearValidationStateIn(modal);
            };
        }

        if (typeof origSubmitLogin === 'function') {
            window.submitModalLogin = async function (e) {
                e.preventDefault();
                const btn = loginForm ? loginForm.querySelector('button[type="submit"]') : null;
                if (btn && btn.dataset.loading === 'true') return;
                setAuthButtonLoading(btn, true, 'Memproses masuk...');
                try {
                    await origSubmitLogin(e);
                } finally {
                    setAuthButtonLoading(btn, false);
                }
            };
        }

        if (typeof origSubmitRegister === 'function') {
            window.submitModalRegister = async function (e) {
                e.preventDefault();
                const btn = regForm ? regForm.querySelector('button[type="submit"]') : null;
                if (btn && btn.dataset.loading === 'true') return;
                setAuthButtonLoading(btn, true, 'Mendaftarkan akun...');
                try {
                    await origSubmitRegister(e);
                } finally {
                    setAuthButtonLoading(btn, false);
                }
            };
        }

        // Backdrop click closes modal; clicks inside modal card never close it
        modal.addEventListener('mousedown', function (e) {
            mouseDownOnBackdrop = e.target === modal;
        });

        modal.addEventListener('click', function (e) {
            if (e.target === modal && mouseDownOnBackdrop && typeof window.closeAuthModal === 'function') {
                window.closeAuthModal();
            }
            mouseDownOnBackdrop = false;
        });

        // Escape key closes modal when open
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
                if (typeof window.closeAuthModal === 'function') {
                    window.closeAuthModal();
                }
            }
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        initDashboardAuthModalUI();
    });
})();
