FROM golang:1.26-alpine AS build
WORKDIR /src
ENV GOWORK=off CGO_ENABLED=0
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
RUN go build -trimpath -ldflags="-s -w" -o /cloud-agent .

FROM alpine:3.23
COPY --from=build /cloud-agent /usr/local/bin/cloud-agent
EXPOSE 3140
ENTRYPOINT ["/usr/local/bin/cloud-agent"]
