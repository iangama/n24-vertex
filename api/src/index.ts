import { makeServer } from "./api/server";

const port = Number(process.env.PORT || 3001);
makeServer().listen(port, () => console.log(`API on :${port}`));
