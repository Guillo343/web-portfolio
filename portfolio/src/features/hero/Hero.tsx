import { motion } from 'motion/react';
import { HeroCanvas } from './HeroCanvas';
import styles from './Hero.module.scss';

export function Hero() {
  return (
    <section id="hero" className={styles.hero}>
      <HeroCanvas />

      {/* z-index sobre el canvas; el canvas es solo decoración (aria-hidden). */}
      <motion.div
        className={`container ${styles.content}`}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <p className={styles.kicker}>Frontend Developer</p>
        <h1 className={styles.title}>
          {/* Placeholder — el mensaje real lo definimos con el copy */}
          Tu frase de apertura aquí.
        </h1>
        <p className={styles.lead}>Una o dos líneas sobre lo que construís.</p>
        <a href="#projects" className={styles.cta}>
          Ver proyectos
        </a>
      </motion.div>
    </section>
  );
}