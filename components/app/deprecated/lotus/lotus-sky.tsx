import styles from '@/components/app/deprecated/lotus/lotus-sky.module.css';

/**
 * The light-mode sky behind the home page's lotus, as the hero drew it.
 *
 * @deprecated Retired with the lotus. See `README.md` beside this file.
 */
export function LotusSky({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.bloom}>
      <div className={styles.sky} aria-hidden="true" />
      <div data-dot-ground="sky">{children}</div>
    </div>
  );
}
