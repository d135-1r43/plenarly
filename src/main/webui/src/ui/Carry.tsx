import { Component, type ReactNode, type RefObject } from 'react';
import { calm } from './motion';

interface Props { within: RefObject<HTMLElement | null>; step: number; children: ReactNode }

/**
 * Takes the cards of a slide along from one step to the next: whatever has the same `data-card` before and after glides to its new
 * place. A class, because only those can look at the screen right before it changes.
 */
export class Carry extends Component<Props> {
  getSnapshotBeforeUpdate(before: Props) {
    if (before.step === this.props.step || calm()) return null;
    return new Map(this.cards().map((card) => [card.dataset.card, card.getBoundingClientRect()]));
  }

  componentDidUpdate(_before: Props, _state: unknown, places: Map<string | undefined, DOMRect> | null) {
    if (!places?.size) return;
    const cards = this.cards();
    // They are there already, so neither they nor what they stand in appears once more
    const settle = (el: Element | null | undefined) => el?.getAnimations().forEach((a) => a.finish());
    settle(cards[0]?.closest('.slide-text > *'));
    cards.filter((card) => places.has(card.dataset.card)).forEach(settle);
    // All places first: a card that moves must not be measured
    const moves = cards.map((card) => ({ card, from: places.get(card.dataset.card), to: card.getBoundingClientRect() }));
    moves.forEach(({ card, from, to }, i) => {
      if (!from) return;
      // The new card shows as much of itself as the old one had, then opens up; scaling would distort the words
      const clip = (right: number, bottom: number) => `inset(0 ${Math.max(0, right)}px ${Math.max(0, bottom)}px 0 round ${getComputedStyle(card).borderTopLeftRadius})`;
      card.animate([
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, clipPath: clip(to.width - from.width, to.height - from.height) },
        { transform: 'none', clipPath: clip(0, 0) },
      ], { duration: 750, delay: Math.min(i, 8) * 35, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'backwards' });
    });
  }

  private cards() {
    return [...(this.props.within.current?.querySelectorAll<HTMLElement>('[data-card]') ?? [])];
  }

  render() {
    return this.props.children;
  }
}
