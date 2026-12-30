import "./landing.css";
import type { CSSProperties } from "react";
import { product } from "@/lib/product";

const start = "/login?konto=nowe";
const answer = "Dzień dobry, sprawdzam to od razu. Proszę spróbować ustawić hasło ponownie. Jeśli to nie pomoże, zadzwonię przed konsultacją.";
const things = [
  ["Szkic odpowiedzi", "Wklejasz wiadomość, dostajesz uprzejmą odpowiedź do sprawdzenia i skopiowania."],
  ["Porządek w skrzynce", "Do dziesięciu maili naraz: temat, priorytet i szkic do każdego, pilne na górze."],
  ["Misje", "Raport ze źródłami, porównanie trzech firm albo notatka ze spotkania."],
] as const;
const steps = [["Załóż konto", "Wystarczy e-mail i hasło albo konto Google."], ["Kliknij przykład", "Czeka pod polem wiadomości, nie trzeba nic wymyślać."], ["Zadaj swoje pytanie", "Wklej prawdziwą wiadomość i popraw szkic po swojemu."]] as const;
const situations = [
  ["Poniedziałek, 8:00", "W skrzynce leży dziewięć maili po weekendzie i nie wiadomo, od którego zacząć."],
  ["Tuż przed spotkaniem", "Klient pisze, że nie może się zalogować, a Ty masz pięć minut."],
  ["Po rozmowie", "Notatki są w trzech miejscach, a ustalenia trzeba komuś wysłać jeszcze dziś."],
] as const;
const questions = [
  ["Czy MAX sam wyśle coś do klienta?", "Nie. Przygotowuje szkic, a wysyłasz go Ty, ze swojej poczty."],
  ["Kto widzi moje rozmowy?", "W aplikacji tylko Ty, po zalogowaniu. Treść pytania trafia też do dostawcy modelu, który pisze odpowiedź."],
  ["Czy odpowiedzi są zawsze poprawne?", "Nie zawsze. Przeczytaj szkic przed wysłaniem, zwłaszcza kwoty, daty i nazwiska."],
  ["Czy są limity?", "Tak, godzinowy i dzienny. Gdy się skończą, MAX napisze, kiedy się odnowią."],
] as const;
const Start = () => <a className="landing-start" href={start}>Zacznij za darmo</a>;

export default function Landing() {
  return <div className="landing">
    <div className="landing-sky" aria-hidden="true"><i /><i /><i /></div>
    <nav className="landing-nav" aria-label="Główna"><b>{product.name}</b><a href="/login">Zaloguj się</a></nav>
    <main>
      <section className="landing-hero">
        <div>
          <h1>{product.slogan[0]} <span>{product.slogan[1]}</span></h1>
          <p>{product.description}</p>
          <Start />
        </div>
        <figure className="landing-demo">
          <figcaption>Przykład</figcaption>
          <p className="landing-ask">{product.example}</p>
          <p className="landing-answer">{answer.split(" ").map((word, index) => <span key={index} style={{ "--i": index } as CSSProperties}>{word} </span>)}</p>
        </figure>
      </section>
      <section className="landing-change reveal">
        <div><h2>Dziś</h2><p>Każdą odpowiedź piszesz od nowa, a pilna sprawa czeka na dole skrzynki.</p></div>
        <div><h2>Z MAX-em</h2><p>Najpierw widzisz to, co pilne, i poprawiasz gotowy szkic zamiast pustej kartki.</p></div>
      </section>
      <section className="landing-things reveal"><h2>Trzy rzeczy, które robi najlepiej</h2>{things.map(([title, text]) => <article key={title}><h3>{title}</h3><p>{text}</p></article>)}</section>
      <section className="landing-steps reveal"><h2>Jak zacząć</h2><ol>{steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol></section>
      <section className="landing-who reveal"><h2>Dla małych firm, w&nbsp;których odpisuje właściciel</h2><dl>{situations.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl></section>
      <section className="landing-faq reveal"><h2>Pytania</h2>{questions.map(([question, reply]) => <details key={question}><summary>{question}</summary><p>{reply}</p></details>)}</section>
      <section className="landing-end reveal"><h2>Następna wiadomość może już mieć szkic.</h2><Start /></section>
    </main>
    <footer className="landing-foot">{product.name}</footer>
  </div>;
}
