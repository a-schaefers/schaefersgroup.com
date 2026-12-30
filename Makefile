PORT ?= 8010

run:
	python3 -m http.server $(PORT) --bind 127.0.0.1 --directory public

.PHONY: run
