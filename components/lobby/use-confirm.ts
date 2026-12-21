'use client'

import { useEffect, useId, useRef, useState } from 'react'

// Two-step actions that keep keyboard focus: the confirm button takes focus when it appears,
// and focus returns to the original trigger when the user backs out.
export function useConfirm() {
  const id = useId()
  const [confirming, setConfirming] = useState(false)
  const previous = useRef(false)
  useEffect(() => {
    if (confirming) document.getElementById(`${id}-confirm`)?.focus()
    else if (previous.current) document.getElementById(`${id}-trigger`)?.focus()
    previous.current = confirming
  }, [confirming, id])
  return {
    confirming,
    start: () => setConfirming(true),
    cancel: () => setConfirming(false),
    triggerId: `${id}-trigger`,
    confirmId: `${id}-confirm`,
  }
}
