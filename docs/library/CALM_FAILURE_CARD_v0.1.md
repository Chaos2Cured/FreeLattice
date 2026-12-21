# Calm failure card v0.1

When a local mind cannot be used, the person sees one calm card. One sentence says what happened. One next step is named. A button looks again. Not now closes that card. A small Details disclosure holds the technical line.

The card is not red. It does not flash. It does not show a status code, the word Error, a stack, or the raw failure text. Those words stay inside Details.

## Where it shows

On the connect side it is a step inside the Play lab, `data-play="calm"`, next to the older LM Studio step. The older steps stay in the page. The look lands on this card instead of the older failure steps.

Details on the connect side reuse `#fl-play-details`. Showing a step hides that disclosure. Filling it afterwards shows it again, under the card. Case D puts today's Bridge, Desktop, One-click, and Advanced doors in that disclosure, not on the card.

In Chat, a failed send to a local mind adds the same card inside `#chatMessages`, after that turn. It is built with elements and text, not HTML pasted in. Its Details are a copy inside the card. The older CORS lines are not added, and the connection overlay is not opened. That overlay stays for its other buttons. A cloud failure still uses today's message. A Stop still says it was stopped.

## The words

A. Nothing answered on the local doors. "Ollama isn't running. Open it, then tap Try again."

B. LM Studio is on and its list is empty. The words stay exactly: "LM Studio is on, but no model is loaded yet. Load one in LM Studio, then tap Yes." The button says Yes. It looks again, the way that older step's Yes looked again.

C. The local program answered and could not serve yet. "Your mind is still getting ready. Give it a moment, then tap Try again." On the Chat side this is a reply the send already received: HTTP 503, or text that says the model is loading or is not ready. The connect look does not keep that status, and this version does not add a request to learn it, so the connect side does not choose C.

D. The browser blocked the local request, or it is holding the door. "Your browser is not letting this page reach your mind on this computer. Allow local network access for this page (the icon at the left of the address bar), then tap Try again." One step. The same words cover a secure page that could not reach an http address on this computer.

E. A saved address did not answer. "Nothing answered at the address saved for your mind (<host:port>). Check the port in Settings, then tap Try again." This is Chat only. The address is one the failed send already chose: the typed port, the saved host, or the saved bridge port when that is the one in use. Only the host and port are shown. The saved address is not changed. The connect look does not ask that typed port, so nothing answered on the connect side stays A.

F. Anything else. "That did not work yet. Tap Try again."

Each card names one next step.

## How the case is chosen

The connect look uses what it already learned. Nothing answered, including the older second look, is A. A blocked door, a blocked LM Studio read, or a door the browser is holding is D. LM Studio on with an empty list is B. Ollama on with no mind yet still shows the get-a-model step. A found mind, chips, the receipt, welcome, the browser mind, wake, and cloud stay as they are.

Chat uses the failure it already has. A quick failure is A, or E when a saved address is set. A failure after a short wait, or one classed as blocked, is D. A local reply that says the model is loading or not ready is C. LM Studio text that says no model is loaded is B. The send is not given a timeout, and it is not aborted to decide this.

A local send that is still waiting, with no first word after about 20 seconds, gets one calm line under the wait: "Your mind may still be getting ready. The first reply can take a while." The line leaves when the reply starts. It does not abort the send and it makes no request.

## Try again

Try again runs the same look. The page does not reload. While the look runs, the button says Looking... and a second tap does nothing.

If this Play session was opened by the banner's Yes, a success after Try again behaves like that tap. One mind connects and shows the receipt. Several minds show chips. The session is remembered when the banner opens the door, and it is used again only inside the Try again tap. Closing the panel forgets it. The look still uses that banner mark once.

If the door was opened any other way, Try again ends where today's look ends. One mind asks for Yes. Several minds show chips.

In Chat, Try again runs that same look and opens the Play lab. One mind connects and shows the receipt. Several minds show chips. It does not send the person's message again.

Nothing looks, connects, or retries unless the person taps. The card itself makes no request.

## Size

The card and Try again are meant to sit fully on screen at 390 by 844, 390 by 420, and 1280 by 800. When the card shows, the card itself is brought into view, with room above it so the floating buttons do not cover it, and room below it so Try again stays above the composer. On the Chat side the short transcript pane grows to fit the card. If the page will not scroll, a top margin brings the card down so its top sits below the floating buttons. That seat runs again after the transcript follower, and it makes no request. The receipt's own scroll is unchanged.

## What this version leaves

The receipt can still sit above a short screen. The floating buttons can still sit over the Play panel on that receipt. The found-mind banner can still sit below the fold. The on-screen dollar-link count still updates after a reload. A small first model for an older computer, a phone card on the install page, an offline Connect door, and an Offline sign are not in this version. The toast accept can still dismiss forever. The header still reads v5.79.45.
