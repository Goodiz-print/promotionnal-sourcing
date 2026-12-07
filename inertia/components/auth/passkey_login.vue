<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useForm } from '@inertiajs/vue3'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import { usePasskey } from '~/composables/use_passkey'
import BaseButton from '~/components/base/base_button.vue'

/**
 * Connexion par passkey, de deux façons : le navigateur propose les passkeys
 * du site dans le champ email (saisie automatique, lancée au montage), ou
 * l'utilisateur clique sur le bouton. Le champ email de la page doit porter
 * `autocomplete="username webauthn"`.
 */
const props = defineProps<{ redirect?: string | null }>()

const { t, locale } = useI18n()
const { supported, authenticate, autofill, cancel } = usePasskey()

const form = useForm({ credential: '' })
const clientError = ref(false)
// Après la redirection d'une connexion refusée, la page peut être remontée :
// l'ancienne instance ne doit plus relancer de cérémonie.
let active = false

function optionsUrl(): string {
  return urlFor('passkey.login.options', { locale: locale.value })
}

function submit(credential: string) {
  form.credential = credential
  const target = urlFor('passkey.login', { locale: locale.value })
  form.post(props.redirect ? `${target}?redirect=${encodeURIComponent(props.redirect)}` : target, {
    // Passkey refusée : la saisie automatique est relancée avec un nouveau défi.
    onError: () => startAutofill(),
  })
}

async function startAutofill() {
  if (!active) return
  try {
    const credential = await autofill(optionsUrl())
    if (credential) submit(credential)
  } catch {
    // Confort en plus du bouton : un échec ici ne doit pas afficher d'erreur.
  }
}

async function login() {
  clientError.value = false
  try {
    const credential = await authenticate(optionsUrl())
    // Fenêtre fermée : le clic a abandonné la saisie automatique, on la relance.
    if (!credential) return startAutofill()
    submit(credential)
  } catch {
    clientError.value = true
    void startAutofill()
  }
}

onMounted(() => {
  active = true
  void startAutofill()
})
onBeforeUnmount(() => {
  active = false
  cancel()
})
</script>

<template>
  <div v-if="supported" class="flex flex-col gap-2">
    <BaseButton variant="secondary" block :loading="form.processing" @click="login">
      {{ t('auth.passkey.login') }}
    </BaseButton>
    <p v-if="form.errors.credential || clientError" class="text-caption font-medium text-danger">
      {{ form.errors.credential ?? t('auth.passkey.failed') }}
    </p>
  </div>
</template>
