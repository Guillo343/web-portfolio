// src/main.tsx — este import es el que falta
import '../styles/global.scss';
import { Contact } from './features/contact/Contact'
import { Hero } from './features/hero/Hero'
import { Footer } from './shared/layout/Footer'
import { Header } from './shared/layout/Header'

function App() {

  return (
    <>
      <Header />
      <main>
        <Hero />
        <Contact />
      </main>
      <Footer />
    </>
  )
}

export default App
