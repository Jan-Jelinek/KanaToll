import gate from '@/assets/sekisho.svg';
import type { JSX } from '@solidjs/web';
import landscape from './assets/landscape.svg';

/** The checkpoint in its landscape. What you put inside hangs on its doors. */
export function Gate(props: { open: boolean; class?: string; children?: JSX.Element }) {
  return (
    <div class={['gate', props.class, { open: props.open }]}>
      <img class="landscape" src={landscape} alt="" />
      <div class="light" />
      <div class="passage">
        <div class="door" />
        <div class="door" />
        {props.children}
      </div>
      <img class="timber" src={gate} alt="" />
    </div>
  );
}
