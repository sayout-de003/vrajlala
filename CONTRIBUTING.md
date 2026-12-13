# Contributing to Vraj Leela

Everyone is welcome: developers, 3D artists, animators, voice artists, writers, historians, translators and musicians.

## Ways to help

- **New chapters and stories.** Krishna, Ram, Shiva, Durga, Hanuman, the Mahabharata, the heroes of our history. Chapters are data in `src/content/` (see `src/content/krishna.js`): NPCs, dialogue, objectives, hints and a small amount of chapter logic. A new content pack can add a whole new universe.
- **Narration and voice-over** in Hindi, English and regional languages.
- **Models and animation**, especially a rigged `assets/krishna.glb` (see the README).
- **Moral lessons and accuracy.** Review the stories, suggest sources, improve the dialogue.
- **Bugs and performance.** Open an issue with your browser, GPU and what happened.

## How

1. Fork the repo and create a branch.
2. Run it locally: `python3 -m http.server 5173`, then open http://localhost:5173.
3. Keep changes focused; follow the existing code style (plain ES modules, no build step).
4. Open a pull request describing what you changed and how you tested it.

## License of contributions

This project is source-available under the **PolyForm Noncommercial License 1.0.0** (see `LICENSE`): free for personal, educational, research, charitable and other noncommercial use; **commercial use is not allowed**.

By submitting a contribution you confirm that you have the right to submit it, and you agree that it is licensed under the same terms as the project. Only submit assets (art, audio, models, text) that you created yourself or that are licensed compatibly (for example CC0, CC-BY, MIT), and credit the source in `THIRD_PARTY_NOTICES.md`.
