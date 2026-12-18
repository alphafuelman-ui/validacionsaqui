const http = require("http");
const enterHandler = require("./api/enter");

const PORT = parseInt(process.env.PORT, 10) || 3000;

const server = http.createServer((req, res) => {
  res.status = function (code) {
    res.statusCode = code;
    return res;
  };
  res.send = function (body) {
    res.end(body);
    return res;
  };
  return enterHandler(req, res);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Proxy funil-klivo-mx rodando na porta ${PORT}`);
});
