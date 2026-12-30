import "server-only";
import { copy, guarded, maxText } from "./guard";
import { checkConversation } from "./input-rules";
import { filterAnswer } from "./output-filter";
import { logEvent } from "./security";

type Filter = (response: Response) => Promise<Response>;
/** Rozmowa: walidacja ostatniej wiadomości przed modelem i filtr całej odpowiedzi przed zapisem oraz ekranem. */
export const guardedChat = (endpoint: string, answer: (request: Request, filter: Filter) => Promise<Response>) => guarded({
  endpoint, refuse: maxText,
  async handle(request, user, body) {
    const filter: Filter = (response) => filterAnswer(response, (reason) => logEvent(user, "zatrzymana odpowiedź", reason));
    if (!body || typeof body !== "object") return answer(request, filter);
    const checked = checkConversation((body as { messages?: unknown }).messages);
    if ("refusal" in checked) {
      await logEvent(user, "odrzucone wejście", checked.refusal.reason);
      return maxText(checked.refusal.message, 400);
    }
    return answer(copy(request, JSON.stringify({ ...body, messages: checked.messages })), filter);
  },
});
