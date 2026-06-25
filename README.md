# External Brain

External Brain is a local-first Chrome extension and local web app for saving highlighted words or phrases into a personal lookup file on your Desktop.

The app stores your data in JSON instead of CSV because meanings and notes often contain commas, quotes, and line breaks. JSON keeps the file simple, readable, and reliable without losing context.

## Project Structure

```text
extension/
server/
README.md
```

## Where Data Is Stored

External Brain writes to:

```text
~/Desktop/External Brain/terms.json
```

Each saved item includes:

- `term`
- `meaning`
- `source_url`
- `source_title`
- `surrounding_text`
- `user_note`
- `episodic_context`
- `created_at`
- `updated_at`

The important human-editable pair is `term` and `meaning`.

## Setup

Requires Node.js `18.0.0` or newer.

1. Install server dependencies:

   ```sh
   cd server
   npm install
   ```

2. Start the local server:

   ```sh
   npm start
   ```

   The dashboard will be available at [http://localhost:8765](http://localhost:8765).

3. Load the extension in Chrome:

   - Open `chrome://extensions`
   - Enable Developer mode
   - Click Load unpacked
   - Select the `extension/` folder

## Usage

Highlight a word or phrase on any webpage, then right-click.

- **Add to External Brain** saves the selected text to `~/Desktop/External Brain/terms.json`.
- **Lookup in External Brain** searches the JSON file and shows the saved meaning on the current page.

Open [http://localhost:8765](http://localhost:8765) to search saved terms and edit meanings, notes, and episodic context.

## API

- `POST /capture` saves a term. If the term already exists, it updates the source/context instead of creating a duplicate.
- `GET /terms` returns all saved terms.
- `GET /terms/:id` returns one saved term.
- `PUT /terms/:id` updates `meaning`, `user_note`, or `episodic_context`.
- `GET /search?q=` searches terms, meanings, notes, and context.
- `GET /lookup?q=` returns the best match for highlighted text.

## Capture Payload

```json
{
  "term": "highlighted text",
  "source_url": "https://example.com/page",
  "source_title": "Example Page",
  "surrounding_text": "The paragraph or nearby block containing the selected text.",
  "created_at": "2026-06-25T12:00:00.000Z"
}
```

## Core Invariant

Every saved term should eventually have:

1. `meaning`: what it means
2. `episodic_context`: where you encountered it

For now, blank meanings are saved as `needs definition`. Blank episodic context is auto-filled from `source_title` and `surrounding_text`.
