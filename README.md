# AlignMe AI — Smart Posture Correction System

<p align="center">
  <b>An AI-powered web application designed to help users monitor and improve their sitting posture.</b>
</p>

<p align="center">
  <a href="https://alignme-ai.vercel.app/">Live Demo</a> •
  <a href="https://github.com/LawishBhatia2501/AlignMe-ai">GitHub Repository</a>
</p>

---

## About the Project

**AlignMe AI** is a posture monitoring and correction project designed to help users develop healthier sitting habits through technology.

The project combines a modern web interface with backend services to provide a foundation for an intelligent posture monitoring application.

The goal is to make posture awareness more accessible by developing a user-friendly platform that can be extended with computer vision, posture classification, and personalized feedback.

## Features

* **Modern User Interface:** A responsive interface designed for a smooth user experience.
* **Posture Monitoring:** Designed to support posture assessment and correction.
* **Full-Stack Architecture:** Separate frontend and backend components.
* **Database Integration:** Backend configuration for MongoDB.
* **User Management:** A backend user model for organizing user-related data.
* **Web Deployment:** Frontend deployment through Vercel.
* **Extensible Architecture:** Structured to support additional posture analysis and monitoring features.

## Tech Stack

### Frontend

* React
* Vite
* TypeScript / JavaScript
* Tailwind CSS
* shadcn/ui

### Backend

* Node.js
* Express.js
* MongoDB

### Development and Deployment

* Git and GitHub
* Visual Studio Code
* Vercel

### Python Libraries and Machine Learning

* OpenCV
* MediaPipe
* RandomForest Classifier
* Scikit-Learn

## Project Structure

The project is organized into separate frontend and backend components.

```text
AlignMe-ai/
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   └── ...
│   ├── package.json
│   └── ...
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js
│   │   ├── models/
│   │   │   └── User.js
│   │   └── server.js
│   ├── package.json
│   └── ...
│
└── README.md
```

*Note: The structure above highlights the main application components. Additional files and directories may exist in the repository.*

## Getting Started

Follow these steps to run the project locally.

### Prerequisites

Install the following tools before getting started:

* [Node.js and npm](https://nodejs.org/)
* [Git](https://git-scm.com/)
* A MongoDB database if required by the backend configuration

### 1. Clone the Repository

```bash
git clone https://github.com/LawishBhatia2501/AlignMe-ai.git
cd AlignMe-ai
```

### 2. Configure the Backend

Open a terminal in the project root and navigate to the backend:

```bash
cd backend
npm install
```

Configure the environment variables required by your backend in a `.env` file.

For example, if your application uses these variable names:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
```

Replace the example database value with your actual MongoDB connection string.

Make sure the variable names match those used in your backend source code.

Start the backend using the script defined in `backend/package.json`. If the project defines a `dev` script, you can use:

```bash
npm run dev
```

### 3. Configure the Frontend

Open a second terminal from the project root:

```bash
cd frontend
npm install
```

Start the development server:

```bash
npm run dev
```

Vite will display the local development URL in the terminal. Open that URL in your browser.

**Important:** The exact startup commands depend on the scripts defined in each `package.json`. Configure the frontend API URL and backend CORS settings as required by your application.

## Environment Variables

Keep sensitive configuration in environment variables rather than committing credentials to GitHub.

Depending on your implementation, these may include:

| Variable         | Purpose                               |
| ---------------- | ------------------------------------- |
| `PORT`           | Backend server port                   |
| `MONGO_URI`      | MongoDB connection string             |
| Frontend API URL | Backend endpoint used by the frontend |

Use the exact variable names expected by your source code.

**Security:** Never commit database credentials, API keys, access tokens, or private environment files to a public repository.

## Deployment

The frontend is deployed on Vercel.

**Live Application:** https://alignme-ai.vercel.app/

For deployment:

1. Push the latest changes to GitHub.
2. Configure the frontend project in Vercel.
3. Configure the backend deployment separately if it runs as an independent service.
4. Add the required environment variables to the appropriate deployment settings.
5. Configure the frontend to communicate with the deployed backend.
6. Verify database connectivity, API responses, and application functionality.

The backend must be hosted on a platform that supports your server requirements if it is not deployed alongside the frontend.

## Future Improvements

Potential areas for further development include:

* Real-time posture detection using computer vision.
* Improved posture classification and feedback.
* Session duration and posture history tracking.
* Personalized posture improvement recommendations.
* Session reports and posture statistics.
* Additional usability and accessibility improvements.

## Contributing

Contributions and suggestions are welcome.

1. Fork the repository.
2. Create a new branch.
3. Make your changes.
4. Commit your changes.
5. Open a pull request describing your improvements.

## Author

**Lawish Bhatia**

* GitHub: [@LawishBhatia2501](https://github.com/LawishBhatia2501)
* Project: [AlignMe AI](https://github.com/LawishBhatia2501/AlignMe-ai)
* Live Demo: [alignme-ai.vercel.app](https://alignme-ai.vercel.app/)

---

<p align="center">
  <b>AlignMe AI — Building better posture habits through technology.</b>
</p>
