import type { Transition } from 'framer-motion'

const enterEase: [number, number, number, number] = [0.25, 0.1, 0.25, 1]
const exitEase: [number, number, number, number] = [0.4, 0, 0.9, 0.6]

export const h5StackEnterTransition: Transition = {
  type: 'tween',
  duration: 0.34,
  ease: enterEase,
}

export const h5StackExitTransition: Transition = {
  type: 'tween',
  duration: 0.28,
  ease: exitEase,
}
