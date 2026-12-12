# Demo builder

Builds the demos at marksph.art/demo/ from the live app repos. Each demo is a copy of the app
whose server address is replaced by a pretend one. Its own Code.gs runs inside the visitor's
browser against sample data (`shared/gas-shim.js`), so the demos never reach the real Google Sheets.

To rebuild after changing an app:

    git clone https://github.com/msaligumba-hub/<repo> src/<repo>   # GHSongBook, enroll, ghregistration, projectcyrus, studydesk, GHHelpdesk
    python3 demo-src/tools/build.py src demo

- `apps/<app>/demo-config.js`: sample data and the login hint shown in the demo badge
- `apps/cyrus/server.js`: stand-in server for Project Cyrus (its Code.gs is not on GitHub)
- `apps/laundry/Code.gs`: copy of the Laundry Clinic server code (shop phone replaced), since it is not on GitHub
- `apps/studydesk/Code.gs`: copy of the Study Desk server code, since it is not on GitHub. Its `demo-config.js` holds the sample students, the sample set and a pretend AI that answers every Claude call with ready-made water cycle content
