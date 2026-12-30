import CopyButton from "../copy-button";
import { missionDate, NO_SOURCES, resultAsText, type MissionResult } from "@/lib/mission-types";

export default function MissionResultView({ result }: { result: MissionResult }) {
  return <article className="mission-result">
    <h2>{result.title}</h2>
    {result.sections.map((section) => <section key={section.heading}>
      <h3>{section.heading}</h3>
      {"text" in section ? <p>{section.text}</p>
        : "items" in section ? section.items.length ? <ul>{section.items.map((item, index) => <li key={index}>{item.text}{item.sources?.map((number) => <span key={number}> [{number}]</span>)}</li>)}</ul> : <p className="mission-meta">{section.empty}</p>
        : section.rows.length ? <div className="mission-table"><table>
          <thead><tr>{section.columns.map((name, index) => <th key={index} scope="col">{name}</th>)}</tr></thead>
          <tbody>{section.rows.map((row, index) => <tr key={index}>{row.map((cell, at) => at ? <td key={at}>{cell}</td> : <th key={at} scope="row">{cell}</th>)}</tr>)}</tbody>
        </table></div> : <p className="mission-meta">{section.empty}</p>}
    </section>)}
    {result.sources && <section><h3>Źródła</h3>{result.sources.length ? <ol>{result.sources.map((source, index) => <li key={index}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></li>)}</ol> : <p className="mission-meta">{NO_SOURCES}</p>}</section>}
    <footer><time dateTime={result.finishedAt}>Wykonano: {missionDate(result.finishedAt)}</time><CopyButton text={resultAsText(result)} label="Kopiuj jako tekst" /></footer>
  </article>;
}
